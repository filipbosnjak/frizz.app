import { z } from 'zod'
import { badRequest } from './http'

/** Parse with a zod schema or throw a 400 with a readable message. */
export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data)
  if (!result.success) {
    const msg = result.error.issues
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join('; ')
    throw badRequest(msg)
  }
  return result.data
}

/** Accepts epoch ms (number, or a numeric/ISO string); yields epoch ms. */
export const tsMs = z.union([z.number(), z.string()]).transform((v, ctx) => {
  let ms: number
  if (typeof v === 'number') ms = v
  else if (/^\d+$/.test(v.trim())) ms = Number(v.trim())
  else ms = Date.parse(v)
  if (!Number.isFinite(ms)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid timestamp' })
    return z.NEVER
  }
  return ms
})

export const idParam = z.coerce.number().int().positive()
