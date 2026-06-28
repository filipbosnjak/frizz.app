import { useTranslation } from 'react-i18next'
import type { Locale } from './types'

/** Current UI locale narrowed to the app's supported set. */
export function useLocale(): Locale {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'en' ? 'en' : 'hr'
}
