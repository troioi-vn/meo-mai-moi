// The deployed SPA is served from Laravel's shell. Read the launch fragment
// before a protected route can replace it with a login redirect.
export const telegramLaunch = /(?:^#|&)tgWebAppData=/.test(window.location.hash)

export async function loadTelegramSdk() {
  if (!telegramLaunch || window.Telegram?.WebApp?.initData) return
  await new Promise<void>((resolve) => {
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-web-app.js'
    script.referrerPolicy = 'no-referrer'
    const finish = () => {
      resolve()
    }
    script.onload = finish
    script.onerror = finish
    document.head.append(script)
    window.setTimeout(finish, 5000)
  })
}
