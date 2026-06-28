import { Languages, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { Locale } from '@/lib/types'

const LANGS: { code: Locale; key: string }[] = [
  { code: 'hr', key: 'language.hr' },
  { code: 'en', key: 'language.en' },
]

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const current = i18n.resolvedLanguage

  const change = (code: Locale) => {
    void i18n.changeLanguage(code)
    document.documentElement.lang = code
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('language.label')}>
          <Languages className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGS.map((l) => (
          <DropdownMenuItem key={l.code} onClick={() => change(l.code)} className="gap-2">
            <Check className={cn('size-4', current === l.code ? 'opacity-100' : 'opacity-0')} />
            {t(l.key)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
