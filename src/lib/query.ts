import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
})

/** Centralized query keys. */
export const qk = {
  me: ['auth', 'me'] as const,
  services: ['services'] as const,
  adminServices: ['admin', 'services'] as const,
  slots: (serviceId: number, from: string, to: string) =>
    ['slots', serviceId, from, to] as const,
  myBookings: ['bookings', 'me'] as const,
  myNotifications: ['notifications', 'me'] as const,
  adminAvailability: (from: string, to: string) =>
    ['admin', 'availability', from, to] as const,
  adminBookings: (status?: string) => ['admin', 'bookings', status ?? 'all'] as const,
  adminPending: ['admin', 'pending'] as const,
}
