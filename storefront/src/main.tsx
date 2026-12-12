import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { createAppRouter } from './app/router'
import { wireSession } from './app/session'
import { store } from './app/store'
import { bootstrapSession } from './features/auth/slice'

/**
 * Mock API mode (`npm run dev:mock`, i.e. `vite --mode mock`): msw answers every /api call in the browser, no backend or
 * database needed. The dynamic import sits behind a build-time constant, so production builds contain none of it.
 * The worker must be ready BEFORE the first request (session refresh, site config), hence the await.
 */
async function enableMocking(): Promise<void> {
  if (import.meta.env.MODE !== 'mock') return
  const { startMocking } = await import('./mocks/browser')
  await startMocking()
}

void enableMocking().then(() => {
  wireSession(store)
  // Once per page load and deliberately outside React: StrictMode runs effects twice in dev, and a second refresh with
  // the already rotated cookie would revoke the whole session family. A failure simply means "not signed in".
  void store.dispatch(bootstrapSession())

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App store={store} router={createAppRouter()} />
    </StrictMode>,
  )
})
