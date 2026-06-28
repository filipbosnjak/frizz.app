import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { BookingStatus } from '@/lib/types'

const styles: Record<BookingStatus, string> = {
  pending: 'bg-warning/15 text-warning border-warning/30',
  approved: 'bg-success/15 text-success border-success/30',
  declined: 'bg-destructive/15 text-destructive border-destructive/30',
  cancelled: 'bg-muted text-muted-foreground border-border',
}

export function StatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  const { t } = useTranslation()
  return (
    <Badge variant="outline" className={cn('font-medium', styles[status], className)}>
      {t(`status.${status}`)}
    </Badge>
  )
}
