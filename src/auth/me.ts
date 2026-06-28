import { queryOptions } from '@tanstack/react-query'
import { api, ApiError } from '@/lib/api'
import { qk } from '@/lib/query'
import type { Me } from '@/lib/types'

export async function fetchMe(): Promise<Me | null> {
  try {
    return await api.get<Me>('/api/auth/me')
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null
    throw e
  }
}

export const meQueryOptions = queryOptions({
  queryKey: qk.me,
  queryFn: fetchMe,
  staleTime: 60_000,
})

export interface AuthState {
  isAuthenticated: boolean
  isAdmin: boolean
  user: Me | null
}

export function deriveAuth(me: Me | null | undefined): AuthState {
  return {
    isAuthenticated: !!me,
    isAdmin: me?.role === 'admin',
    user: me ?? null,
  }
}
