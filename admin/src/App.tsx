import type { createBrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { RouterProvider } from 'react-router-dom'
import type { AppStore } from './app/store'
import { ToastViewport } from './components/common/ToastViewport'

interface AppProps {
  store: AppStore
  router: ReturnType<typeof createBrowserRouter>
}

/** Providers + router. The store and router are created in main.tsx (and by tests). */
export default function App({ store, router }: AppProps) {
  return (
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastViewport />
    </Provider>
  )
}
