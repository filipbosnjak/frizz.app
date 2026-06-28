import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Scissors } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { GoogleSignInButton } from '@/components/google-signin-button'
import { useLogin } from '@/auth/useAuth'
import { ApiError } from '@/lib/api'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search.redirect === 'string' ? { redirect: search.redirect } : {},
  beforeLoad: ({ context, search }) => {
    if (context.auth.isAuthenticated) {
      throw redirect({ href: search.redirect || (context.auth.isAdmin ? '/admin' : '/book') })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const search = Route.useSearch()
  const login = useLogin()

  const onCredential = (credential: string) => {
    login.mutate(credential, {
      onSuccess: (me) => {
        const target = search.redirect || (me.role === 'admin' ? '/admin' : '/book')
        void navigate({ href: target })
      },
      onError: (e) => {
        toast.error(e instanceof ApiError ? e.message : t('toast.error'))
      },
    })
  }

  return (
    <div className="grid min-h-[70dvh] place-items-center">
      <Card className="w-full max-w-sm border-border/70">
        <CardContent className="flex flex-col items-center gap-6 px-6 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <Scissors className="size-7" />
          </span>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {t('auth.signInTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">{t('auth.signInSubtitle')}</p>
          </div>
          <GoogleSignInButton onCredential={onCredential} />
        </CardContent>
      </Card>
    </div>
  )
}
