/**
 * End-to-end regression test for the reported bug:
 *
 *   "When I create an available slot as admin, the rest of the users cannot see
 *    any available slots, no matter what date or time I picked."
 *
 * This spins up the WHOLE app (the production Docker image — Node server serving
 * the built SPA + the SQLite-backed API) with Testcontainers, then drives the
 * real frontend with a real browser (Playwright):
 *
 *   1. Admin signs in and creates availability via the *natural default* flow in
 *      the schedule dialog (open it, accept the defaults, click Create).
 *   2. A customer opens the booker and must see open slots.
 *
 * The browser clock is pinned to a fixed, future *Wednesday* so the test is
 * deterministic regardless of the weekday it runs on. With the bug present, the
 * schedule dialog defaults the day to the *Monday of the current week* (already
 * in the past), so the created window produces zero bookable slots and the
 * customer sees nothing — this test FAILS. After the fix (the dialog disables
 * past days and defaults to the first selectable day), the same flow creates a
 * future window and the customer sees slots — this test PASSES.
 *
 * Auth normally requires Google sign-in, which can't be automated, so the image
 * is started with ALLOW_TEST_LOGIN=1 (development-only seam) to mint sessions.
 */
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const ADMIN_EMAIL = 'admin@frizz.test'
const CUSTOMER_EMAIL = 'customer@frizz.test'
const ACTION_TIMEOUT = 20_000

/**
 * A deterministic "now" to pin the browser to: a Wednesday at least ~10 days in
 * the future, at 05:00 UTC (= 07:00 Europe/Zagreb in summer). Chosen so that:
 *  - the schedule's current-week Monday (the buggy default) is clearly in the PAST, and
 *  - a window created "today" at 09:00–12:00 is in the FUTURE (now is 07:00), so
 *    the fixed behaviour yields real, bookable slots.
 */
function pinnedNow(): Date {
  const base = new Date(Date.now() + 10 * 86_400_000)
  let d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 5, 0, 0, 0))
  while (d.getUTCDay() !== 3 /* Wednesday */) d = new Date(d.getTime() + 86_400_000)
  return d
}

async function signIn(
  browser: Browser,
  baseURL: string,
  fixedNow: Date,
  email: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL })
  // Mint a session cookie (shared with the context's pages) without Google.
  const res = await context.request.post(`${baseURL}/api/auth/test-login`, { data: { email } })
  if (!res.ok()) {
    throw new Error(`test-login failed for ${email}: ${res.status()} ${await res.text()}`)
  }
  const page = await context.newPage()
  page.setDefaultTimeout(ACTION_TIMEOUT)
  // Freeze Date.now()/new Date() in the page (timers/animations keep running).
  await page.clock.setFixedTime(fixedNow)
  return { context, page }
}

async function main() {
  const fixedNow = pinnedNow()
  console.log(`[e2e] pinned browser clock to ${fixedNow.toISOString()} (a Wednesday)`)
  console.log(`[e2e] building app image from ${ROOT} (first run can take a few minutes) …`)

  const built = await GenericContainer.fromDockerfile(ROOT).build()
  console.log('[e2e] image built — starting container …')

  const container: StartedTestContainer = await built
    .withEnvironment({
      NODE_ENV: 'development', // non-Secure cookies over http + enables the test-login seam
      ALLOW_TEST_LOGIN: '1',
      PORT: '3000',
      DB_PATH: '/data/app.db',
      TZ: 'Europe/Zagreb',
      SESSION_JWT_SECRET: 'e2e-only-session-secret-not-used-in-production-0123456789',
      ADMIN_EMAILS: ADMIN_EMAIL,
    })
    .withExposedPorts(3000)
    .withWaitStrategy(Wait.forHttp('/api/health', 3000).forStatusCode(200))
    .withStartupTimeout(120_000)
    .start()

  const baseURL = `http://localhost:${container.getMappedPort(3000)}`
  console.log(`[e2e] app is up at ${baseURL}`)

  const browser = await chromium.launch()
  let failure: unknown = null
  let customerPage: Page | undefined

  try {
    /* ---- 1) ADMIN: create availability via the natural default flow ---- */
    const { page: adminPage } = await signIn(browser, baseURL, fixedNow, ADMIN_EMAIL)
    await adminPage.goto('/admin/schedule', { waitUntil: 'domcontentloaded' })
    await adminPage.getByTestId('add-availability').click()
    const submit = adminPage.getByTestId('range-submit')
    await submit.waitFor({ state: 'visible' })
    await submit.click()
    // The dialog closes on a successful create.
    await submit.waitFor({ state: 'hidden' })
    console.log('[e2e] admin created an availability window via the default dialog flow')

    /* ---- 2) CUSTOMER: open the booker and look for open slots ---- */
    const { page: custPage } = await signIn(browser, baseURL, fixedNow, CUSTOMER_EMAIL)
    customerPage = custPage
    await custPage.goto('/book', { waitUntil: 'domcontentloaded' })
    await custPage.locator('a[href^="/book/"]').first().click()
    // Wait for the booker to settle (slots query resolves) before asserting.
    await custPage.getByRole('heading').first().waitFor({ state: 'visible' })

    let sawSlot = false
    try {
      await custPage.getByTestId('slot-button').first().waitFor({ state: 'visible' })
      sawSlot = true
    } catch {
      sawSlot = false
    }
    const slotCount = await custPage.getByTestId('slot-button').count()
    console.log(`[e2e] customer booker shows ${slotCount} open slot button(s)`)

    assert.ok(
      sawSlot && slotCount > 0,
      'BUG REPRODUCED: admin created availability but the customer sees NO open slots.',
    )
    console.log('[e2e] PASS ✔  customer can see the admin-created availability')
  } catch (e) {
    failure = e
    if (customerPage) {
      const shot = path.join(os.tmpdir(), 'frizz-e2e-customer.png')
      try {
        await customerPage.screenshot({ path: shot, fullPage: true })
        console.error(`[e2e] saved customer screenshot to ${shot}`)
      } catch {
        /* ignore screenshot errors */
      }
    }
  } finally {
    await browser.close()
    await container.stop()
  }

  if (failure) {
    console.error('\n[e2e] FAIL x', failure instanceof Error ? failure.message : failure)
    process.exit(1)
  }
  console.log('\n[e2e] all good')
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
