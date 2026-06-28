import { useState, type ReactNode } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  useAdminServices,
  useDeleteService,
  useSaveService,
  type ServiceInput,
} from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import { fmtDuration, fmtPrice } from '@/lib/datetime'
import { serviceName, type Service } from '@/lib/types'

export const Route = createFileRoute('/_admin/admin/services')({
  component: AdminServicesPage,
})

const DURATIONS = [30, 60, 90, 120]

function AdminServicesPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data, isLoading } = useAdminServices()
  const del = useDeleteService()
  const [editing, setEditing] = useState<Service | null>(null)
  const [open, setOpen] = useState(false)

  const services = data ?? []

  const openCreate = () => {
    setEditing(null)
    setOpen(true)
  }
  const openEdit = (s: Service) => {
    setEditing(s)
    setOpen(true)
  }

  return (
    <div>
      <PageHeader
        title={t('admin.services.title')}
        subtitle={t('admin.services.subtitle')}
        action={
          <Button onClick={openCreate}>
            <Plus className="size-4" />
            {t('admin.services.add')}
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : services.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {t('admin.services.empty')}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {services.map((s) => (
            <Card key={s.id} className={s.active ? '' : 'opacity-60'}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-semibold">{serviceName(s, locale)}</h3>
                    {!s.active && (
                      <Badge variant="outline" className="text-xs">
                        {t('admin.services.inactiveBadge')}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" />
                      {fmtDuration(s.durationMin, locale)}
                    </span>
                    {s.priceCents != null && (
                      <span className="tabular-nums">· {fmtPrice(s.priceCents, s.currency, locale)}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                    <Pencil className="size-4" />
                  </Button>
                  {s.active && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-destructive">
                          <Trash2 className="size-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('admin.services.deleteTitle')}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {t('admin.services.deleteDesc', { name: serviceName(s, locale) })}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() =>
                              del.mutate(s.id, {
                                onSuccess: () => toast.success(t('toast.deleted')),
                                onError: () => toast.error(t('toast.error')),
                              })
                            }
                          >
                            {t('common.delete')}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ServiceFormDialog open={open} onOpenChange={setOpen} editing={editing} />
    </div>
  )
}

function ServiceFormDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  editing: Service | null
}) {
  const { t } = useTranslation()
  const save = useSaveService()

  // key remounts the form when switching between create/edit targets
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? t('admin.services.edit') : t('admin.services.add')}
          </DialogTitle>
        </DialogHeader>
        <ServiceForm
          key={editing?.id ?? 'new'}
          editing={editing}
          pending={save.isPending}
          onCancel={() => onOpenChange(false)}
          onSubmit={(input) =>
            save.mutate(
              { id: editing?.id, input },
              {
                onSuccess: () => {
                  toast.success(editing ? t('toast.saved') : t('toast.created'))
                  onOpenChange(false)
                },
                onError: (e) => toast.error(e instanceof Error ? e.message : t('toast.error')),
              },
            )
          }
        />
      </DialogContent>
    </Dialog>
  )
}

function ServiceForm({
  editing,
  pending,
  onSubmit,
  onCancel,
}: {
  editing: Service | null
  pending: boolean
  onSubmit: (input: ServiceInput) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [nameHr, setNameHr] = useState(editing?.nameHr ?? '')
  const [nameEn, setNameEn] = useState(editing?.nameEn ?? '')
  const [descHr, setDescHr] = useState(editing?.descriptionHr ?? '')
  const [descEn, setDescEn] = useState(editing?.descriptionEn ?? '')
  const [durationMin, setDurationMin] = useState(String(editing?.durationMin ?? 30))
  const [price, setPrice] = useState(
    editing?.priceCents != null ? (editing.priceCents / 100).toFixed(2) : '',
  )
  const [active, setActive] = useState(editing?.active ?? true)
  const [sortOrder, setSortOrder] = useState(String(editing?.sortOrder ?? 0))

  const valid = nameHr.trim() && nameEn.trim()

  const handleSubmit = () => {
    if (!valid) return
    const parsedPrice = price.trim() ? Math.round(parseFloat(price.replace(',', '.')) * 100) : null
    onSubmit({
      nameHr: nameHr.trim(),
      nameEn: nameEn.trim(),
      descriptionHr: descHr.trim() || null,
      descriptionEn: descEn.trim() || null,
      durationMin: Number(durationMin),
      priceCents: parsedPrice != null && !Number.isNaN(parsedPrice) ? parsedPrice : null,
      active,
      sortOrder: Number(sortOrder) || 0,
    })
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('admin.services.nameHr')}>
          <Input value={nameHr} onChange={(e) => setNameHr(e.target.value)} />
        </Field>
        <Field label={t('admin.services.nameEn')}>
          <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('admin.services.descHr')}>
          <Textarea value={descHr} onChange={(e) => setDescHr(e.target.value)} rows={2} />
        </Field>
        <Field label={t('admin.services.descEn')}>
          <Textarea value={descEn} onChange={(e) => setDescEn(e.target.value)} rows={2} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('admin.services.duration')}>
          <Select value={durationMin} onValueChange={setDurationMin}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DURATIONS.map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d} min
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t('admin.services.price')}>
          <Input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0.00"
          />
        </Field>
        <Field label={t('admin.services.sortOrder')}>
          <Input
            inputMode="numeric"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="active" checked={active} onCheckedChange={setActive} />
        <Label htmlFor="active">{t('admin.services.active')}</Label>
      </div>

      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button onClick={handleSubmit} disabled={!valid || pending}>
          {t('common.save')}
        </Button>
      </DialogFooter>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}
