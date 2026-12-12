import i18n, { type BackendModule, type ResourceKey } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { supportedLocales, type SupportedLocale } from '@/lib/locale-url'
import { createLanguageDetector, languageDetectionOptions } from './language-detector'
import { namespaces } from './namespaces'

export { supportedLocales, type SupportedLocale } from '@/lib/locale-url'

export const localeNames: Record<SupportedLocale, string> = {
  en: 'English',
  es: 'Español',
  vi: 'Tiếng Việt',
  uk: 'Українська',
  ru: 'Русский',
}

// English is the fallback for every language, so it ships with the app. The
// others are one chunk each. vite.config.ts precaches `locale-*` chunks, which
// is what lets an offline reader switch to a language they never opened.
const english = namespaces(
  import.meta.glob<Record<string, unknown>>('./locales/en/*.json', {
    eager: true,
    import: 'default',
  })
)

const loaders: Record<
  Exclude<SupportedLocale, 'en'>,
  () => Promise<{ default: Record<string, ResourceKey> }>
> = {
  es: () => import('./locale-es'),
  ru: () => import('./locale-ru'),
  uk: () => import('./locale-uk'),
  vi: () => import('./locale-vi'),
}

const localeChunks: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read: (language, namespace, callback) => {
    const load = (loaders as Partial<Record<string, (typeof loaders)['es']>>)[language]
    if (!load) {
      callback(new Error(`No translations for ${language}`), null)
      return
    }
    load().then(
      (chunk) => {
        callback(null, chunk.default[namespace])
      },
      (error: unknown) => {
        console.error(`Failed to load ${language} translations`, error)
        callback(error instanceof Error ? error : new Error(String(error)), null)
      }
    )
  },
}

const isTest = process.env.NODE_ENV === 'test'

// Tests always start in English
if (!isTest) {
  i18n.use(createLanguageDetector())
}

/**
 * Resolves once the reader's language is loaded. Rendering waits for it, or the
 * page would flash English first. A failed chunk also resolves, in English.
 */
export const i18nReady = i18n
  .use(localeChunks)
  .use(initReactI18next)
  .init({
    resources: { en: english },
    partialBundledLanguages: true,
    lng: isTest ? 'en' : undefined, // Force English in tests, auto-detect otherwise
    fallbackLng: 'en',
    supportedLngs: supportedLocales,
    defaultNS: 'common',
    ns: Object.keys(english),
    interpolation: {
      escapeValue: false,
    },
    // Only configure detection in non-test environments
    ...(isTest
      ? {}
      : {
          detection: languageDetectionOptions,
        }),
  })

export default i18n
