import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

export function GoogleSignInButton({
  onCredential,
}: {
  onCredential: (credential: string) => void
}) {
  const { t, i18n } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  // The GIS script loads asynchronously — wait for window.google to appear.
  useEffect(() => {
    if (window.google?.accounts?.id) {
      setReady(true)
      return
    }
    let tries = 0
    const id = window.setInterval(() => {
      if (window.google?.accounts?.id) {
        setReady(true)
        window.clearInterval(id)
      } else if (++tries > 60) {
        window.clearInterval(id)
      }
    }, 100)
    return () => window.clearInterval(id)
  }, [])

  const handle = useCallback(
    (response: google.accounts.id.CredentialResponse) => onCredential(response.credential),
    [onCredential],
  )

  useEffect(() => {
    if (!ready || !CLIENT_ID || !ref.current) return
    window.google!.accounts.id.initialize({
      client_id: CLIENT_ID,
      callback: handle,
      use_fedcm_for_prompt: true,
    })
    ref.current.innerHTML = ''
    window.google!.accounts.id.renderButton(ref.current, {
      type: 'standard',
      theme: 'filled_blue',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: 280,
      locale: i18n.resolvedLanguage,
    })
  }, [ready, handle, i18n.resolvedLanguage])

  if (!CLIENT_ID) {
    return (
      <p className="max-w-xs text-center text-sm text-muted-foreground">
        {t('auth.notConfigured')}
      </p>
    )
  }

  return (
    <div className="flex min-h-[44px] items-center justify-center">
      {!ready && (
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t('auth.loadingGoogle')}
        </span>
      )}
      <div ref={ref} className={ready ? '' : 'hidden'} />
    </div>
  )
}
