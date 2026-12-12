/**
 * Browser entry of the mock API mode. Imported dynamically from main.tsx ONLY when `import.meta.env.MODE === 'mock'`
 * (`npm run dev:mock`), so no msw code reaches a production bundle.
 */
import { setupWorker } from 'msw/browser'
import { mountDemoBar } from './demoBar'
import { mockHandlers } from './handlers'

export async function startMocking(): Promise<void> {
  const worker = setupWorker(...mockHandlers)
  await worker.start({
    // Vite assets, fonts, placeholders and everything else that is not /api/v1 pass straight through.
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: '/mockServiceWorker.js' },
    quiet: true,
  })
  console.info(
    '%cMAANDHAGA demo mode: every /api call is answered by an in-browser mock (msw). No backend, no database.%c Sign in with demo@maandhaga.test / Demo@12345.',
    'font-weight:bold',
    'font-weight:normal',
  )
  mountDemoBar()
}
