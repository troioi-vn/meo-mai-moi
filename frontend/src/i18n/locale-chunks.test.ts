import { expect, it } from 'vite-plus/test'
import i18n from './index'

it('loads a language only when someone switches to it', async () => {
  expect(i18n.hasResourceBundle('es', 'common')).toBe(false)

  await i18n.changeLanguage('es')

  expect(i18n.t('common:nav.main')).toBe('Navegación principal')
  expect(i18n.hasResourceBundle('vi', 'common')).toBe(false)
})
