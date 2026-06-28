import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Clock } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useServices } from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import { fmtDuration, fmtPrice } from '@/lib/datetime'
import { serviceDescription, serviceName } from '@/lib/types'

export const Route = createFileRoute('/_app/book/')({
  component: ServicesPage,
})

function ServicesPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data: services, isLoading } = useServices()

  return (
    <div>
      <PageHeader title={t('booking.chooseService')} subtitle={t('booking.chooseServiceSub')} />

      {isLoading ? (
        <div className="grid gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : !services || services.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {t('admin.services.empty')}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {services.map((s) => {
            const desc = serviceDescription(s, locale)
            return (
              <Link
                key={s.id}
                to="/book/$serviceId"
                params={{ serviceId: String(s.id) }}
                className="group"
              >
                <Card className="h-full transition-colors group-hover:border-primary/60 group-hover:bg-accent/30">
                  <CardContent className="flex items-center gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-semibold">
                        {serviceName(s, locale)}
                      </h3>
                      {desc && (
                        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{desc}</p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                          <Clock className="size-3.5" />
                          {fmtDuration(s.durationMin, locale)}
                        </span>
                        {s.priceCents != null && (
                          <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary tabular-nums">
                            {fmtPrice(s.priceCents, s.currency, locale)}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
