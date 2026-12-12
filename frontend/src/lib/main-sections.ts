import { matchPath } from 'react-router-dom'
import { Cat, ListChecks, PawPrint, WalletCards, type LucideIcon } from 'lucide-react'

export type MainSectionId = 'pets' | 'habits' | 'finances' | 'requests'

export interface MainSection {
  id: MainSectionId
  to: string
  labelKey: `nav.${MainSectionId}`
  icon: LucideIcon
  /** Pages that highlight this section, including ones that only belong to it by topic. */
  routes: string[]
  /** The section's main screen, where a second tap scrolls up instead of navigating. */
  rootRoutes: string[]
}

export const mainSections: readonly MainSection[] = [
  {
    id: 'pets',
    to: '/',
    labelKey: 'nav.pets',
    icon: Cat,
    routes: ['/', '/pets/*', '/groups/*', '/litters/*'],
    rootRoutes: ['/'],
  },
  {
    id: 'habits',
    to: '/habits',
    labelKey: 'nav.habits',
    icon: ListChecks,
    routes: ['/habits/*'],
    rootRoutes: ['/habits'],
  },
  {
    id: 'finances',
    to: '/finance',
    labelKey: 'nav.finances',
    icon: WalletCards,
    routes: ['/finance/*'],
    rootRoutes: ['/finance', '/finance/:ledgerId/overview'],
  },
  {
    id: 'requests',
    to: '/requests',
    labelKey: 'nav.requests',
    icon: PawPrint,
    routes: ['/requests/*', '/helpers/*'],
    rootRoutes: ['/requests'],
  },
]

const matchesAny = (routes: readonly string[], pathname: string) =>
  routes.some((route) => matchPath(route, pathname) !== null)

export const getActiveSection = (pathname: string): MainSection | undefined =>
  mainSections.find((section) => matchesAny(section.routes, pathname))

export const isSectionRoot = (section: MainSection, pathname: string) =>
  matchesAny(section.rootRoutes, pathname)

/** Open chats, sign-in pages and long forms: the bar would cover what the user is doing. */
const focusedRoutes = [
  '/messages/:chatId',
  '/login',
  '/register',
  '/forgot-password',
  '/password/reset/:token',
  '/email/verify/*',
  '/invite/:token',
  '/pets/create',
  '/helper/create',
  '/helper/:id/edit',
]

export const isFocusedRoute = (pathname: string) => matchesAny(focusedRoutes, pathname)
