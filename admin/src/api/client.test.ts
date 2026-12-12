import { HttpResponse, http as mswHttp } from 'msw'
import { server } from '../test/server'
import { API, authResponse, envelope, fail, ok } from '../test/utils'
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
    server.use(mswHttp.get(`${API}/admin/ping`, ({ request }) => ok({ auth: request.headers.get('authorization') })))
    await expect(api.get<{ auth: string }>('/admin/ping')).resolves.toEqual({ auth: 'Bearer abc' })
  })

  it('refreshes once for several concurrent 401s (single flight) and retries each request', async () => {
    const state = session('old')
    let refreshCalls = 0
    server.use(
      mswHttp.post(`${API}/auth/refresh`, async () => {
        refreshCalls++
        await new Promise((r) => setTimeout(r, 30))
        return ok({ ...authResponse(), accessToken: 'fresh' })
      }),
      mswHttp.get(`${API}/admin/data/:n`, ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer fresh' ? ok({ n: params.n }) : fail(401, 'UNAUTHORIZED', 'Expired'),
      ),
    )
    const results = await Promise.all([api.get('/admin/data/1'), api.get('/admin/data/2'), api.get('/admin/data/3')])
    expect(results).toEqual([{ n: '1' }, { n: '2' }, { n: '3' }])
    expect(refreshCalls).toBe(1)
    expect(state.token).toBe('fresh')
    expect(state.expired).toBe(0)
  })

  it('ends the session when the refresh itself is rejected', async () => {
    const state = session('old')
    server.use(
      mswHttp.post(`${API}/auth/refresh`, () => fail(401, 'INVALID_REFRESH_TOKEN', 'Sign in again')),
      mswHttp.get(`${API}/admin/data`, () => fail(401, 'UNAUTHORIZED', 'Expired')),
    )
    await expect(api.get('/admin/data')).rejects.toMatchObject({ status: 401, code: 'INVALID_REFRESH_TOKEN' })
    expect(state.expired).toBe(1)
  })

  it('does not end the session on a network failure during refresh', async () => {
    const state = session('old')
    server.use(
      mswHttp.post(`${API}/auth/refresh`, () => HttpResponse.error()),
      mswHttp.get(`${API}/admin/data`, () => fail(401, 'UNAUTHORIZED', 'Expired')),
    )
    await expect(api.get('/admin/data')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    expect(state.expired).toBe(0)
  })

  it('turns an error envelope into an ApiError with field errors', async () => {
    session('abc')
    server.use(mswHttp.post(`${API}/admin/x`, () => fail(400, 'VALIDATION_FAILED', 'Invalid', [{ field: 'name', message: 'is required' }])))
    const err = await api.post('/admin/x', {}).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: [{ field: 'name', message: 'is required' }] })
  })

  it('rejects a non-envelope body', async () => {
    session('abc')
    server.use(mswHttp.get(`${API}/admin/raw`, () => HttpResponse.json({ hello: 'world' })))
    await expect(api.get('/admin/raw')).rejects.toMatchObject({ code: 'BAD_RESPONSE' })
    expect(envelope(1).success).toBe(true)
  })

  it('cleanParams drops empty values', () => {
    expect(cleanParams({ q: '', page: 0, status: undefined, lowStock: false, size: 20 })).toEqual({ page: 0, lowStock: false, size: 20 })
  })
})
