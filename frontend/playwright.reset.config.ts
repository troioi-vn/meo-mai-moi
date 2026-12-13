import { defineConfig } from '@playwright/test'
import config from './playwright.config'

export default defineConfig(config, {
  globalSetup: './e2e/reset-setup.ts',
})
