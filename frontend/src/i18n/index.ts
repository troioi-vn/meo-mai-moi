import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { supportedLocales, type SupportedLocale } from '@/lib/locale-url'
import { createLanguageDetector, languageDetectionOptions } from './language-detector'

// Import English translations - use type assertions for JSON files
import enCommon from './locales/en/common.json'
import enAuth from './locales/en/auth.json'
import enPets from './locales/en/pets.json'
import enSettings from './locales/en/settings.json'
import enValidation from './locales/en/validation.json'
import enHelper from './locales/en/helper.json'
import enPlacement from './locales/en/placement.json'
import enHabits from './locales/en/habits.json'
import enMedia from './locales/en/media.json'
import enResourceInvitations from './locales/en/resourceInvitations.json'
import enGroups from './locales/en/groups.json'
import enFinance from './locales/en/finance.json'

// Import Russian translations - use type assertions for JSON files
import ruCommon from './locales/ru/common.json'
import ruAuth from './locales/ru/auth.json'
import ruPets from './locales/ru/pets.json'
import ruSettings from './locales/ru/settings.json'
import ruValidation from './locales/ru/validation.json'
import ruHelper from './locales/ru/helper.json'
import ruPlacement from './locales/ru/placement.json'
import ruHabits from './locales/ru/habits.json'
import ruMedia from './locales/ru/media.json'
import ruResourceInvitations from './locales/ru/resourceInvitations.json'
import ruGroups from './locales/ru/groups.json'
import ruFinance from './locales/ru/finance.json'

// Import Vietnamese translations - use type assertions for JSON files
import viCommon from './locales/vi/common.json'
import viAuth from './locales/vi/auth.json'
import viPets from './locales/vi/pets.json'
import viSettings from './locales/vi/settings.json'
import viValidation from './locales/vi/validation.json'
import viHelper from './locales/vi/helper.json'
import viPlacement from './locales/vi/placement.json'
import viHabits from './locales/vi/habits.json'
import viMedia from './locales/vi/media.json'
import viResourceInvitations from './locales/vi/resourceInvitations.json'
import viGroups from './locales/vi/groups.json'
import viFinance from './locales/vi/finance.json'

// Import Ukrainian translations - use type assertions for JSON files
import ukCommon from './locales/uk/common.json'
import ukAuth from './locales/uk/auth.json'
import ukPets from './locales/uk/pets.json'
import ukSettings from './locales/uk/settings.json'
import ukValidation from './locales/uk/validation.json'
import ukHelper from './locales/uk/helper.json'
import ukPlacement from './locales/uk/placement.json'
import ukHabits from './locales/uk/habits.json'
import ukMedia from './locales/uk/media.json'
import ukResourceInvitations from './locales/uk/resourceInvitations.json'
import ukGroups from './locales/uk/groups.json'
import ukFinance from './locales/uk/finance.json'

// Import Spanish translations - use type assertions for JSON files
import esCommon from './locales/es/common.json'
import esAuth from './locales/es/auth.json'
import esPets from './locales/es/pets.json'
import esSettings from './locales/es/settings.json'
import esValidation from './locales/es/validation.json'
import esHelper from './locales/es/helper.json'
import esPlacement from './locales/es/placement.json'
import esHabits from './locales/es/habits.json'
import esMedia from './locales/es/media.json'
import esResourceInvitations from './locales/es/resourceInvitations.json'
import esGroups from './locales/es/groups.json'
import esFinance from './locales/es/finance.json'

export { supportedLocales, type SupportedLocale } from '@/lib/locale-url'

export const localeNames: Record<SupportedLocale, string> = {
  en: 'English',
  es: 'Español',
  vi: 'Tiếng Việt',
  uk: 'Українська',
  ru: 'Русский',
}

const isTest = process.env.NODE_ENV === 'test'

// Build i18n instance conditionally
const i18nInstance = i18n

// Only use LanguageDetector in non-test environments
if (!isTest) {
  i18nInstance.use(createLanguageDetector())
}

// Force reload after adding translations
void i18nInstance.use(initReactI18next).init({
  resources: {
    en: {
      common: enCommon,
      auth: enAuth,
      pets: enPets,
      settings: enSettings,
      validation: enValidation,
      helper: enHelper,
      placement: enPlacement,
      habits: enHabits,
      media: enMedia,
      resourceInvitations: enResourceInvitations,
      groups: enGroups,
      finance: enFinance,
    },
    es: {
      common: esCommon,
      auth: esAuth,
      pets: esPets,
      settings: esSettings,
      validation: esValidation,
      helper: esHelper,
      placement: esPlacement,
      habits: esHabits,
      media: esMedia,
      resourceInvitations: esResourceInvitations,
      groups: esGroups,
      finance: esFinance,
    },
    ru: {
      common: ruCommon,
      auth: ruAuth,
      pets: ruPets,
      settings: ruSettings,
      validation: ruValidation,
      helper: ruHelper,
      placement: ruPlacement,
      habits: ruHabits,
      media: ruMedia,
      resourceInvitations: ruResourceInvitations,
      groups: ruGroups,
      finance: ruFinance,
    },
    vi: {
      common: viCommon,
      auth: viAuth,
      pets: viPets,
      settings: viSettings,
      validation: viValidation,
      helper: viHelper,
      placement: viPlacement,
      habits: viHabits,
      media: viMedia,
      resourceInvitations: viResourceInvitations,
      groups: viGroups,
      finance: viFinance,
    },
    uk: {
      common: ukCommon,
      auth: ukAuth,
      pets: ukPets,
      settings: ukSettings,
      validation: ukValidation,
      helper: ukHelper,
      placement: ukPlacement,
      habits: ukHabits,
      media: ukMedia,
      resourceInvitations: ukResourceInvitations,
      groups: ukGroups,
      finance: ukFinance,
    },
  },
  lng: isTest ? 'en' : undefined, // Force English in tests, auto-detect otherwise
  fallbackLng: 'en',
  supportedLngs: supportedLocales,
  defaultNS: 'common',
  ns: [
    'common',
    'auth',
    'pets',
    'settings',
    'validation',
    'helper',
    'placement',
    'habits',
    'media',
    'resourceInvitations',
    'groups',
    'finance',
  ],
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
