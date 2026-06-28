import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { qk } from './query'
import type {
  AvailabilityResponse,
  Booking,
  NotificationsResponse,
  Service,
  SlotsResponse,
} from './types'

/* ----------------------------- customer ------------------------------- */
export function useServices() {
  return useQuery({
    queryKey: qk.services,
    queryFn: () => api.get<Service[]>('/api/services'),
  })
}

export function useSlots(
  serviceId: number,
  fromIso: string,
  toIso: string,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.slots(serviceId, fromIso, toIso),
    queryFn: () =>
      api.get<SlotsResponse>(
        `/api/slots?serviceId=${serviceId}&from=${encodeURIComponent(
          fromIso,
        )}&to=${encodeURIComponent(toIso)}`,
      ),
    enabled,
  })
}

export function useMyBookings() {
  return useQuery({
    queryKey: qk.myBookings,
    queryFn: () => api.get<Booking[]>('/api/bookings/me'),
  })
}

export function useCreateBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { serviceId: number; startAt: number; note?: string }) =>
      api.post<Booking>('/api/bookings', input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myBookings })
      qc.invalidateQueries({ queryKey: ['slots'] })
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useCancelBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.post(`/api/bookings/${id}/cancel`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myBookings })
      qc.invalidateQueries({ queryKey: ['slots'] })
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useMyNotifications() {
  return useQuery({
    queryKey: qk.myNotifications,
    queryFn: () => api.get<NotificationsResponse>('/api/notifications/me'),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids?: number[]) =>
      api.post('/api/notifications/read', ids && ids.length ? { ids } : {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myNotifications }),
  })
}

/* ------------------------------- admin -------------------------------- */
export interface ServiceInput {
  nameHr: string
  nameEn: string
  descriptionHr?: string | null
  descriptionEn?: string | null
  durationMin: number
  priceCents?: number | null
  currency?: string
  active?: boolean
  sortOrder?: number
}

export function useAdminServices() {
  return useQuery({
    queryKey: qk.adminServices,
    queryFn: () => api.get<Service[]>('/api/admin/services'),
  })
}

export function useSaveService() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: ServiceInput }) =>
      id
        ? api.patch<Service>(`/api/admin/services/${id}`, input)
        : api.post<Service>('/api/admin/services', input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminServices })
      qc.invalidateQueries({ queryKey: qk.services })
    },
  })
}

export function useDeleteService() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.del(`/api/admin/services/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminServices })
      qc.invalidateQueries({ queryKey: qk.services })
    },
  })
}

export function useAdminAvailability(fromIso: string, toIso: string) {
  return useQuery({
    queryKey: qk.adminAvailability(fromIso, toIso),
    queryFn: () =>
      api.get<AvailabilityResponse>(
        `/api/admin/availability?from=${encodeURIComponent(
          fromIso,
        )}&to=${encodeURIComponent(toIso)}`,
      ),
  })
}

function invalidateAdminSchedule(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['admin'] })
  qc.invalidateQueries({ queryKey: ['slots'] })
}

export function useCreateAvailability() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { startAt: number; endAt: number; note?: string }) =>
      api.post('/api/admin/availability', input),
    onSuccess: () => invalidateAdminSchedule(qc),
  })
}

export function useDeleteAvailability() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.del(`/api/admin/availability/${id}`),
    onSuccess: () => invalidateAdminSchedule(qc),
  })
}

export function useCreateBlock() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { startAt: number; endAt: number; reason?: string }) =>
      api.post('/api/admin/blocks', input),
    onSuccess: () => invalidateAdminSchedule(qc),
  })
}

export function useDeleteBlock() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.del(`/api/admin/blocks/${id}`),
    onSuccess: () => invalidateAdminSchedule(qc),
  })
}

export function useAdminBookings(status?: string) {
  return useQuery({
    queryKey: qk.adminBookings(status),
    queryFn: () =>
      api.get<Booking[]>(
        `/api/admin/bookings${status ? `?status=${status}` : ''}`,
      ),
  })
}

export function useApproveBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.post(`/api/admin/bookings/${id}/approve`),
    onSuccess: () => invalidateAdminSchedule(qc),
  })
}

export function useDeclineBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, note }: { id: number; note?: string }) =>
      api.post(`/api/admin/bookings/${id}/decline`, { note }),
    onSuccess: () => invalidateAdminSchedule(qc),
  })
}

export function useAdminPending(enabled = true) {
  return useQuery({
    queryKey: qk.adminPending,
    queryFn: () => api.get<{ pending: number }>('/api/admin/notifications/count'),
    enabled,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })
}
