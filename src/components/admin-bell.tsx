import { Link } from '@tanstack/react-router'
import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAdminPending } from '@/lib/hooks'

export function AdminBell() {
  const { t } = useTranslation()
  const { data } = useAdminPending()
  const pending = data?.pending ?? 0

  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link to="/admin" aria-label={t('admin.pendingRequests')}>
        <Inbox className="size-5" />
        {pending > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-[1.125rem] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
            {pending > 9 ? '9+' : pending}
          </span>
        )}
      </Link>
    </Button>
  )
}
