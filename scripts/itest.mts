/* End-to-end API integration test. Boots the real server in-process,
   forges sessions (we know the secret), and exercises the full booking flow.
   Run: tsx scripts/itest.mts  (env is set below). */

const PORT = 3022
const BASE = `http://localhost:${PORT}`
const DB = './local-itest.db'

process.env.NODE_ENV = 'development'
process.env.PORT = String(PORT)
process.env.DB_PATH = DB
process.env.SESSION_JWT_SECRET = 'itest-secret'
process.env.GOOGLE_CLIENT_ID = 'itest-client'
process.env.ADMIN_EMAILS = 'admin@frizz.test'
process.env.TZ = 'Europe/Zagreb'

import { existsSync, rmSync } from 'node:fs'
for (const suffix of ['', '-wal', '-shm']) if (existsSync(DB + suffix)) rmSync(DB + suffix)

let passed = 0
let failed = 0
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.log(`  ✗ ${name}`, extra ?? '')
  }
}

async function req(
  method: string,
  path: string,
  opts: { cookie?: string; body?: unknown } = {},
) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.cookie ? { Cookie: `session=${opts.cookie}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const text = await res.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    /* non-json */
  }
  return { status: res.status, json }
}

async function main() {
  await import('../server/index.ts') // boots: migrate + seed + listen
  const { db } = await import('../server/db/client.ts')
  const { users } = await import('../server/db/schema.ts')
  const { signSession } = await import('../server/lib/auth.ts')

  // wait for health
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(BASE + '/api/health')
      if (r.ok) break
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100))
  }

  // seed users directly
  const admin = db
    .insert(users)
    .values({ googleSub: 'g-admin', email: 'admin@frizz.test', name: 'Admin', role: 'admin' })
    .returning()
    .get()
  const cust = db
    .insert(users)
    .values({ googleSub: 'g-cust', email: 'cust@frizz.test', name: 'Customer', role: 'customer' })
    .returning()
    .get()

  const adminCookie = signSession({ uid: admin.id, sub: admin.googleSub, email: admin.email, role: 'admin' })
  const custCookie = signSession({ uid: cust.id, sub: cust.googleSub, email: cust.email, role: 'customer' })

  console.log('\n[auth + gating]')
  check('anon /api/services -> 401', (await req('GET', '/api/services')).status === 401)
  const me = await req('GET', '/api/auth/me', { cookie: custCookie })
  check('customer /api/auth/me -> 200 role customer', me.status === 200 && me.json?.role === 'customer', me.json)
  const adminMe = await req('GET', '/api/auth/me', { cookie: adminCookie })
  check('admin role re-derived from allowlist', adminMe.json?.role === 'admin', adminMe.json)
  check(
    'customer blocked from admin route -> 403',
    (await req('GET', '/api/admin/services', { cookie: custCookie })).status === 403,
  )

  console.log('\n[services]')
  const services = await req('GET', '/api/services', { cookie: custCookie })
  check('seeded services listed', Array.isArray(services.json) && services.json.length >= 4, services.json?.length)
  const service = services.json[0] // Šišanje, 30 min
  check('first service is 30 min', service.durationMin === 30, service)

  console.log('\n[availability + slots]')
  const startMs = Math.floor((Date.now() + 24 * 3600 * 1000) / 60000) * 60000
  const endMs = startMs + 3 * 3600 * 1000
  const avail = await req('POST', '/api/admin/availability', {
    cookie: adminCookie,
    body: { startAt: startMs, endAt: endMs },
  })
  check('admin creates availability -> 201', avail.status === 201, avail.json)

  const from = Date.now()
  const to = Date.now() + 2 * 24 * 3600 * 1000
  const slots = await req(
    'GET',
    `/api/slots?serviceId=${service.id}&from=${from}&to=${to}`,
    { cookie: custCookie },
  )
  const slotList: string[] = slots.json?.slots ?? []
  check('slots generated', slotList.length > 0, slotList.length)
  check('first slot == window start', new Date(slotList[0]).getTime() === startMs, {
    first: slotList[0],
    expected: new Date(startMs).toISOString(),
  })
  // 3h window, 30-min service => 6 slots
  check('expected slot count (6)', slotList.length === 6, slotList.length)

  const offGrid = await req('POST', '/api/bookings', {
    cookie: custCookie,
    body: { serviceId: service.id, startAt: startMs + 7 * 60000 },
  })
  check('off-grid (non-30min) booking rejected -> 400', offGrid.status === 400, offGrid.status)

  console.log('\n[booking + double-booking guard]')
  const book = await req('POST', '/api/bookings', {
    cookie: custCookie,
    body: { serviceId: service.id, startAt: startMs },
  })
  check('booking created -> 201 pending', book.status === 201 && book.json?.status === 'pending', book.json)

  const adminFeed = await req('GET', '/api/notifications/me', { cookie: adminCookie })
  check(
    'admin notified of new request (booking_requested)',
    (adminFeed.json?.items ?? []).some((n: any) => n.type === 'booking_requested'),
    adminFeed.json?.unread,
  )

  const dupe = await req('POST', '/api/bookings', {
    cookie: custCookie,
    body: { serviceId: service.id, startAt: startMs },
  })
  check('overlapping booking rejected -> 409', dupe.status === 409, dupe.status)

  const slots2 = await req(
    'GET',
    `/api/slots?serviceId=${service.id}&from=${from}&to=${to}`,
    { cookie: custCookie },
  )
  check(
    'booked slot removed from availability',
    !(slots2.json?.slots ?? []).includes(slotList[0]),
    slots2.json?.slots?.length,
  )

  console.log('\n[admin queue + approve + notifications]')
  const pending = await req('GET', '/api/admin/bookings?status=pending', { cookie: adminCookie })
  check('admin sees 1 pending', Array.isArray(pending.json) && pending.json.length === 1, pending.json?.length)
  check('pending booking includes customer', pending.json?.[0]?.user?.email === 'cust@frizz.test', pending.json?.[0]?.user)

  const count1 = await req('GET', '/api/admin/notifications/count', { cookie: adminCookie })
  check('pending count = 1', count1.json?.pending === 1, count1.json)

  const approve = await req('POST', `/api/admin/bookings/${book.json.id}/approve`, { cookie: adminCookie })
  check('approve -> 200 approved', approve.status === 200 && approve.json?.booking?.status === 'approved', approve.json)

  const count2 = await req('GET', '/api/admin/notifications/count', { cookie: adminCookie })
  check('pending count back to 0', count2.json?.pending === 0, count2.json)

  const notifs = await req('GET', '/api/notifications/me', { cookie: custCookie })
  check(
    'customer got booking_approved notification (unread)',
    notifs.json?.unread === 1 && notifs.json?.items?.[0]?.type === 'booking_approved',
    notifs.json,
  )

  console.log('\n[cancel frees slot]')
  const cancel = await req('POST', `/api/bookings/${book.json.id}/cancel`, { cookie: custCookie })
  check('customer cancels approved booking -> 200', cancel.status === 200, cancel.json)
  const slots3 = await req(
    'GET',
    `/api/slots?serviceId=${service.id}&from=${from}&to=${to}`,
    { cookie: custCookie },
  )
  check('slot available again after cancel', (slots3.json?.slots ?? []).includes(slotList[0]), slots3.json?.slots?.length)

  console.log('\n[notification payloads]')
  // The customer's confirmation says WHICH appointment was confirmed.
  const approvedNotif = (notifs.json?.items ?? []).find((n: any) => n.type === 'booking_approved')
  check(
    'confirmation notification carries the appointment summary',
    !!approvedNotif?.booking?.service?.nameHr && typeof approvedNotif?.booking?.startAt === 'string',
    approvedNotif,
  )
  // After the customer cancels, the admin is notified of the cancellation.
  const adminFeed2 = await req('GET', '/api/notifications/me', { cookie: adminCookie })
  const cancelNotif = (adminFeed2.json?.items ?? []).find((n: any) => n.type === 'booking_cancelled')
  check('admin notified of cancellation (booking_cancelled)', !!cancelNotif, adminFeed2.json)
  check(
    'cancellation notification carries the appointment summary',
    !!cancelNotif?.booking?.service?.nameHr && typeof cancelNotif?.booking?.startAt === 'string',
    cancelNotif,
  )

  console.log(`\n==== ${passed} passed, ${failed} failed ====`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
