import { namespaces } from './namespaces'

export default namespaces(
  import.meta.glob<Record<string, unknown>>('./locales/ru/*.json', {
    eager: true,
    import: 'default',
  })
)
