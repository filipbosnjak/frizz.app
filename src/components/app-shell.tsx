import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Scissors } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/auth/useAuth'
import { LanguageSwitcher } from './language-switcher'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'
import { NotificationBell } from './notification-bell'
import { NotificationToaster } from './notification-toaster'
import { AdminBell } from './admin-bell'

interface NavItem {
  to: string
  label: string
}

function NavLinks({ items }: { items: NavItem[] }) {
  return (
    <>
      {items.map((it) => (
        <Link
          key={it.to}
          to={it.to}
          className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          activeProps={{ className: 'bg-accent !text-foreground' }}
          activeOptions={{ exact: it.to === '/admin' }}
        >
          {it.label}
        </Link>
      ))}
    </>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { isAuthenticated, isAdmin, user } = useAuth()

  const items: NavItem[] = []
  if (isAuthenticated) {
    items.push({ to: '/book', label: t('nav.book') })
    items.push({ to: '/me', label: t('nav.myAppointments') })
    if (isAdmin) {
      items.push({ to: '/admin', label: t('nav.admin') })
      items.push({ to: '/admin/schedule', label: t('nav.schedule') })
      items.push({ to: '/admin/services', label: t('nav.services') })
    }
  }

  return (
    <div className="min-h-dvh">
      {isAuthenticated && <NotificationToaster />}
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
          <Link to="/" className="mr-1 flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Scissors className="size-4" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">{t('app.name')}</span>
          </Link>

          {isAuthenticated && (
            <nav className="ml-2 hidden items-center gap-0.5 sm:flex">
              <NavLinks items={items} />
            </nav>
          )}

          <div className="ml-auto flex items-center gap-0.5">
            {isAuthenticated && isAdmin && <AdminBell />}
            {isAuthenticated && <NotificationBell />}
            <LanguageSwitcher />
            <ThemeToggle />
            {user && <UserMenu me={user} />}
          </div>
        </div>

        {isAuthenticated && (
          <nav className="flex items-center gap-0.5 overflow-x-auto border-t px-3 py-1.5 sm:hidden">
            <NavLinks items={items} />
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  )
}
