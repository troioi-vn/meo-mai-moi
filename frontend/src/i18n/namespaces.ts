/** Keys translation files by namespace: './locales/es/pets.json' becomes 'pets'. */
export function namespaces(files: Record<string, Record<string, unknown>>) {
  return Object.fromEntries(
    Object.entries(files).map(([path, texts]) => [path.replace(/^.*\/|\.json$/g, ''), texts])
  )
}
