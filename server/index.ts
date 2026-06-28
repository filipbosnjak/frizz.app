import express from 'express'
import cookieParser from 'cookie-parser'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { env } from './env'
import { runMigrations } from './db/client'
import { seedDefaultServices } from './db/seed'
import { authenticate, requireAdmin } from './middleware/auth'
import { HttpError } from './lib/http'
import { authRouter } from './routes/auth'
import { servicesRouter } from './routes/services'
import { slotsRouter } from './routes/slots'
import { bookingsRouter } from './routes/bookings'
import { notificationsRouter } from './routes/notifications'
import { adminRouter } from './routes/admin'

// Volume is mounted at container start: migrate + seed before serving.
runMigrations()
seedDefaultServices()

const app = express()
app.set('trust proxy', 1) // behind Railway's TLS proxy
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

const api = express.Router()
api.get('/health', (_req, res) => res.json({ ok: true }))
api.use(authenticate)
api.use('/auth', authRouter)
api.use('/services', servicesRouter)
api.use('/slots', slotsRouter)
api.use('/bookings', bookingsRouter)
api.use('/notifications', notificationsRouter)
api.use('/admin', requireAdmin, adminRouter)
// unmatched API paths -> JSON 404 (so the SPA fallback never swallows them)
api.use((_req, res) => res.status(404).json({ error: 'Not found' }))
app.use('/api', api)

// Serve the built SPA whenever it exists (decoupled from NODE_ENV so a
// misconfigured environment can never reduce the deploy to API-only).
const distDir = path.resolve(process.cwd(), 'dist/public')
if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')))
} else if (env.isProd) {
  console.warn(`[server] static dir not found at ${distDir}`)
}

// Central error handler (must have 4 args).
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _next: express.NextFunction,
  ) => {
    const status = err instanceof HttpError ? err.status : 500
    const message = err instanceof Error ? err.message : 'Server error'
    if (status >= 500) console.error(err)
    res.status(status).json({ error: message })
  },
)

app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`[frizz] listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`)
})
