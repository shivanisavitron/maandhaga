/**
 * Browser entry of the mock API mode. Imported dynamically from main.tsx ONLY when `import.meta.env.MODE === 'mock'`
 * (`npm run dev:mock`), so no msw code reaches a production bundle.
 */
import { setupWorker } from 'msw/browser'
import { getDb } from './db'
import { mountDemoBar } from './demoBar'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demoAccounts'
import { mockHandlers } from './handlers'

export async function startMocking(): Promise<void> {
  const worker = setupWorker(...mockHandlers)
  await worker.start({
    // Vite assets, fonts, placeholders and everything else that is not /api/v1 or /media pass straight through.
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: '/mockServiceWorker.js' },
    quiet: true,
  })
  getDb()
  console.info(
    `%cMAANDHAGA admin demo mode: every /api call is answered by an in-browser mock (msw). No backend, no database.%c Sign in with ${DEMO_ACCOUNTS.map((a) => a.email).join(' or ')} / ${DEMO_PASSWORD}.`,
    'font-weight:bold',
    'font-weight:normal',
  )
  mountDemoBar()
}
