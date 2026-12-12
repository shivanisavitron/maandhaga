import { HttpResponse, http } from 'msw'
import { server } from '../test/server'
import { API, authResponse, envelope, fail, ok } from '../test/fixtures'
import { ApiError, api, cleanParams, configureSession } from './client'

function session(initial: string | null) {
  const state = { token: initial, expired: 0, refreshed: 0 }
  configureSession({
    getToken: () => state.token,
    onRefreshed: (auth) => {
      state.refreshed++
      state.token = auth.accessToken
    },
    onSessionExpired: () => {
      state.expired++
    },
  })
  return state
}

describe('api client', () => {
  it('sends the in-memory access token as a bearer header and unwraps the envelope', async () => {
    session('abc')
    server.use(http.get(`${API}/me`, ({ request }) => ok({ auth: request.headers.get('authorization') })))
    await expect(api.get<{ auth: string }>('/me')).resolves.toEqual({ auth: 'Bearer abc' })
  })

  it('sends no Authorization header for anonymous visitors', async () => {
    session(null)
    server.use(http.get(`${API}/home`, ({ request }) => ok({ auth: request.headers.get('authorization') })))
    await expect(api.get('/home')).resolves.toEqual({ auth: null })
  })

  it('refreshes once for several concurrent 401s (single flight) and retries each request', async () => {
    const state = session('old')
    let refreshCalls = 0
    server.use(
      http.post(`${API}/auth/refresh`, async () => {
        refreshCalls++
        await new Promise((r) => setTimeout(r, 30))
        return ok({ ...authResponse(), accessToken: 'fresh' })
      }),
      http.get(`${API}/data/:n`, ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer fresh' ? ok({ n: params.n }) : fail(401, 'UNAUTHORIZED', 'Expired'),
      ),
    )
    const results = await Promise.all([api.get('/data/1'), api.get('/data/2'), api.get('/data/3')])
    expect(results).toEqual([{ n: '1' }, { n: '2' }, { n: '3' }])
    expect(refreshCalls).toBe(1)
    expect(state.token).toBe('fresh')
    expect(state.expired).toBe(0)
  })

  it('ends the session when the refresh itself is rejected', async () => {
    const state = session('old')
    server.use(
      http.post(`${API}/auth/refresh`, () => fail(401, 'INVALID_REFRESH_TOKEN', 'Sign in again')),
      http.get(`${API}/data`, () => fail(401, 'UNAUTHORIZED', 'Expired')),
    )
    await expect(api.get('/data')).rejects.toMatchObject({ status: 401, code: 'INVALID_REFRESH_TOKEN' })
    expect(state.expired).toBe(1)
  })

  it('does not end the session on a network failure during refresh', async () => {
    const state = session('old')
    server.use(
      http.post(`${API}/auth/refresh`, () => HttpResponse.error()),
      http.get(`${API}/data`, () => fail(401, 'UNAUTHORIZED', 'Expired')),
    )
    await expect(api.get('/data')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    expect(state.expired).toBe(0)
  })

  it('never tries to refresh when an anonymous visitor gets a 401', async () => {
    const state = session(null)
    let refreshCalls = 0
    server.use(
      http.post(`${API}/auth/refresh`, () => {
        refreshCalls++
        return ok(authResponse())
      }),
      http.get(`${API}/cart`, () => fail(401, 'UNAUTHORIZED', 'Sign in')),
    )
    await expect(api.get('/cart')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
    expect(refreshCalls).toBe(0)
    expect(state.expired).toBe(0)
  })

  it('turns an error envelope into an ApiError with field errors', async () => {
    session('abc')
    server.use(http.post(`${API}/x`, () => fail(400, 'VALIDATION_FAILED', 'Invalid', [{ field: 'name', message: 'is required' }])))
    const err = await api.post('/x', {}).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: [{ field: 'name', message: 'is required' }] })
  })

  it('rejects a non-envelope body', async () => {
    session('abc')
    server.use(http.get(`${API}/raw`, () => HttpResponse.json({ hello: 'world' })))
    await expect(api.get('/raw')).rejects.toMatchObject({ code: 'BAD_RESPONSE' })
    expect(envelope(1).success).toBe(true)
  })

  it('reports a server error without a body with a readable message', async () => {
    session('abc')
    server.use(http.get(`${API}/boom`, () => new HttpResponse(null, { status: 500 })))
    await expect(api.get('/boom')).rejects.toMatchObject({ status: 500, code: 'HTTP_500', message: 'Something went wrong on the server.' })
  })
})

describe('cleanParams', () => {
  it('drops empty values and joins arrays with commas', () => {
    expect(cleanParams({ q: '', category: 'kurtis', size: ['M', 'L'], color: [], page: 0, inStock: true, minPrice: undefined, x: null })).toEqual({
      category: 'kurtis',
      size: 'M,L',
      page: 0,
      inStock: true,
    })
  })
})
