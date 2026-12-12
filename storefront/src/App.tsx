import { HelmetProvider } from 'react-helmet-async'
import { Provider } from 'react-redux'
import { RouterProvider, type RouterProviderProps } from 'react-router-dom'
import type { AppStore } from './app/store'
import { SiteConfigProvider } from './app/SiteConfig'

interface AppProps {
  store: AppStore
  router: RouterProviderProps['router']
}

/** Providers + router. The store and router are created in main.tsx (and by tests). */
export default function App({ store, router }: AppProps) {
  return (
    <Provider store={store}>
      <HelmetProvider>
        <SiteConfigProvider>
          <RouterProvider router={router} />
        </SiteConfigProvider>
      </HelmetProvider>
    </Provider>
  )
}
