export default function globalSetup() {
  if (process.env.SKIP_E2E_SETUP === 'true') {
    console.log('E2E setup skipped (SKIP_E2E_SETUP=true).')
    return
  }

  console.log(
    'E2E setup: using the running app as it is. To wipe and reseed the local Docker database first, run vp run e2e:reset.'
  )
}
