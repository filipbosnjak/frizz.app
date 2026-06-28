import type { User } from './db/schema'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Populated by the authenticate() middleware from the session cookie.
      user?: User
    }
  }
}

export {}
