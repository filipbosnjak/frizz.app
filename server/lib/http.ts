import type { Request, Response, NextFunction } from 'express'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'HttpError'
  }
}

export const badRequest = (m = 'Bad request') => new HttpError(400, m)
export const unauthorized = (m = 'Not authenticated') => new HttpError(401, m)
export const forbidden = (m = 'Not authorized') => new HttpError(403, m)
export const notFound = (m = 'Not found') => new HttpError(404, m)
export const conflict = (m = 'Conflict') => new HttpError(409, m)

type Handler = (req: Request, res: Response, next: NextFunction) => unknown | Promise<unknown>

/** Wrap an async route handler so thrown/rejected errors reach the error middleware. */
export function asyncHandler(fn: Handler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
