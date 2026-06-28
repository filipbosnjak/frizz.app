import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { qk } from '@/lib/query'
import { deriveAuth, meQueryOptions, type AuthState } from './me'
import type { Me } from '@/lib/types'

export function useAuth(): AuthState {
  const { data } = useQuery(meQueryOptions)
  return deriveAuth(data)
}

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (credential: string) => api.post<Me>('/api/auth/google', { credential }),
    onSuccess: (me) => {
      qc.setQueryData(qk.me, me)
    },
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/auth/logout'),
    onSuccess: () => {
      // Clear all user-specific cached data FIRST, then seed the logged-out
      // value so the always-mounted `me` observer reads null without a refetch
      // (avoids a Splash flash + redundant /api/auth/me round-trip).
      qc.removeQueries()
      qc.setQueryData(qk.me, null)
    },
  })
}
