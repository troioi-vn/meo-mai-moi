import { namespaces } from './namespaces'

export default namespaces(
  import.meta.glob<Record<string, unknown>>('./locales/uk/*.json', {
    eager: true,
    import: 'default',
  })
)
