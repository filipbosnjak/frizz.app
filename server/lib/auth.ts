import { OAuth2Client } from 'google-auth-library'
import jwt from 'jsonwebtoken'
import type { CookieOptions } from 'express'
import { env, ADMIN_EMAILS } from '../env'

const googleClient = new OAuth2Client()

export interface GooglePayload {
  sub: string
  email: string
  emailVerified: boolean
  name?: string
  picture?: string
}

/** Verify a Google ID token (validates signature, aud, iss, exp against Google's JWKS). */
export async function verifyGoogleCredential(credential: string): Promise<GooglePayload> {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new Error('GOOGLE_CLIENT_ID is not configured on the server')
  }
  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: env.GOOGLE_CLIENT_ID,
  })
  const p = ticket.getPayload()
  if (!p || !p.sub || !p.email) {
    throw new Error('Invalid Google token payload')
  }
  return {
    sub: p.sub,
    email: p.email.toLowerCase(),
    emailVerified: Boolean(p.email_verified),
    name: p.name,
    picture: p.picture,
  }
}

export function isAdminEmail(email: string): boolean {
  return ADMIN_EMAILS.has(email.trim().toLowerCase())
}

export type Role = 'customer' | 'admin'

export interface SessionClaims {
  uid: number
  sub: string
  email: string
  name?: string
  role: Role
}

export function signSession(claims: SessionClaims): string {
  return jwt.sign(claims, env.SESSION_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '7d',
  })
}

export function verifySession(token: string): SessionClaims {
  return jwt.verify(token, env.SESSION_JWT_SECRET, { algorithms: ['HS256'] }) as SessionClaims
}

export const SESSION_COOKIE = 'session'

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.secureCookies,
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
}

// Used when clearing — must match attributes except maxAge.
export const clearCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.secureCookies,
  sameSite: 'lax',
  path: '/',
}
