import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { defaultHandlers } from './defaults'
import { server } from './server'

// The first render of a page lazy-loads its chunk, which can take a moment on a cold test worker.
configure({ asyncUtilTimeout: 15000 })

// jsdom has no layout engine: these are only needed by components that measure or scroll.
window.scrollTo = () => undefined

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
beforeEach(() => server.use(...defaultHandlers))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  window.localStorage.clear()
})
afterAll(() => server.close())
