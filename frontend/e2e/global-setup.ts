import { execSync } from 'node:child_process'

interface ComposeConfig {
  name?: string
  services?: { backend?: { environment?: Record<string, string | null> } }
}

const artisan = 'docker compose exec -T -u www-data backend php artisan'

/**
 * Does nothing unless E2E_RESET_DB=true. The reset wipes the database that the
 * Docker app uses, which every worktree shares, whatever PLAYWRIGHT_BASE_URL
 * points at. SKIP_E2E_SETUP=true always wins.
 */
async function globalSetup() {
  if (process.env.SKIP_E2E_SETUP === 'true') {
    console.log('E2E setup skipped (SKIP_E2E_SETUP=true).')
    return
  }

  if (process.env.E2E_RESET_DB !== 'true') {
    console.log(
      'E2E setup: using the running app as it is. To wipe and reseed the local Docker database first, set E2E_RESET_DB=true.'
    )
    return
  }

  const { project, database } = resetTarget()
  console.log(
    `E2E_RESET_DB=true: recreating changed containers in Compose project "${project}", then WIPING and reseeding its database "${database}".`
  )

  run('docker compose --profile e2e up -d')
  await waitForApp()

  // -u www-data, never root: the seeders attach pet photos, and Media Library
  // creates storage/media-library/temp on first use. Left owned by root, that
  // directory makes every later upload fail with "mkdir(): Permission denied",
  // because PHP-FPM runs as www-data.
  // No --force: Laravel then refuses to wipe without a prompt in production.
  run(`${artisan} migrate:fresh`)
  run(`${artisan} db:seed --class=E2ETestingSeeder`)
  // Last, so the suite sends to MailHog even if DEMO_MAILER_PROFILE says otherwise.
  run(`${artisan} db:seed --class=E2EEmailConfigurationSeeder`)
  run(`${artisan} queue:restart`)

  console.log(`E2E setup: "${database}" wiped and reseeded.`)
}

function run(command: string) {
  execSync(command, { stdio: 'inherit' })
}

/** What the reset would wipe, as Compose resolves it. Refuses if it cannot tell. */
function resetTarget() {
  const config = JSON.parse(
    execSync('docker compose --profile e2e config --format json', { encoding: 'utf8' })
  ) as ComposeConfig
  const project = config.name
  const database = config.services?.backend?.environment?.DB_DATABASE

  if (!project || !database) {
    throw new Error('E2E_RESET_DB: cannot tell which database would be wiped, so nothing was done.')
  }

  return { project, database }
}

async function waitForApp() {
  for (let attempt = 0; attempt < 40; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    try {
      execSync('curl -fsI http://localhost:8000', { stdio: 'ignore' })
      return
    } catch {
      // Not up yet.
    }
  }

  throw new Error('The app did not answer on http://localhost:8000. Nothing was wiped.')
}

export default globalSetup
