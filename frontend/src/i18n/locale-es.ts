import { namespaces } from './namespaces'

export default namespaces(
  import.meta.glob<Record<string, unknown>>('./locales/es/*.json', {
    eager: true,
    import: 'default',
  })
)
