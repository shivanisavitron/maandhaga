import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { authApi, type RegisterPayload } from '../../api/auth'
import { refreshSession, toApiError } from '../../api/client'
import type { AuthResponse, FieldError, UserDto } from '../../types/api'

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous'

export interface AuthState {
  status: AuthStatus
  /** In memory only (never localStorage). Lost on reload, then restored by a silent refresh (bootstrapSession). */
  accessToken: string | null
  user: UserDto | null
  /** True when a running session ended (refresh failed): the login page explains it. */
  sessionExpired: boolean
}

const initialState: AuthState = { status: 'unknown', accessToken: null, user: null, sessionExpired: false }

/** Restore the session after a page load via the refresh cookie. Never throws: a failure means "anonymous". */
export const bootstrapSession = createAsyncThunk('auth/bootstrap', async (_: void, { dispatch }) => {
  try {
    const auth = await refreshSession()
    dispatch(authActions.sessionStarted(auth))
  } catch {
    dispatch(authActions.signedOut())
  }
})

/** Serializable failure of a sign-in/registration attempt (what forms render). */
export interface AuthFailure {
  status: number
  code: string
  message: string
  fieldErrors: FieldError[]
}

function toFailure(e: unknown): AuthFailure {
  const err = toApiError(e)
  return { status: err.status, code: err.code, message: err.message, fieldErrors: err.fieldErrors }
}

/** Signs in; rejects with an `AuthFailure` payload so forms can show `fieldErrors` / the server message. */
export const login = createAsyncThunk<UserDto, { email: string; password: string }, { rejectValue: AuthFailure }>(
  'auth/login',
  async (p, { dispatch, rejectWithValue }) => {
    try {
      const auth = await authApi.login(p.email.trim(), p.password)
      dispatch(authActions.sessionStarted(auth))
      return auth.user
    } catch (e) {
      return rejectWithValue(toFailure(e))
    }
  },
)

export const register = createAsyncThunk<UserDto, RegisterPayload, { rejectValue: AuthFailure }>(
  'auth/register',
  async (p, { dispatch, rejectWithValue }) => {
    try {
      const auth = await authApi.register({ ...p, name: p.name.trim(), email: p.email.trim(), phone: p.phone?.trim() || undefined })
      dispatch(authActions.sessionStarted(auth))
      return auth.user
    } catch (e) {
      return rejectWithValue(toFailure(e))
    }
  },
)

export const logout = createAsyncThunk('auth/logout', async (_: void, { dispatch }) => {
  try {
    await authApi.logout()
  } catch {
    // The local session is cleared regardless; a stale cookie expires server-side.
  }
  dispatch(authActions.signedOut())
})

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionStarted(state, action: PayloadAction<AuthResponse>) {
      state.status = 'authenticated'
      state.accessToken = action.payload.accessToken
      state.user = action.payload.user
      state.sessionExpired = false
    },
    /** Silent token rotation: keep the session, swap the token and the user. */
    tokenRefreshed(state, action: PayloadAction<AuthResponse>) {
      state.status = 'authenticated'
      state.accessToken = action.payload.accessToken
      state.user = action.payload.user
    },
    userUpdated(state, action: PayloadAction<UserDto>) {
      state.user = action.payload
    },
    signedOut(state) {
      state.status = 'anonymous'
      state.accessToken = null
      state.user = null
    },
    sessionExpired(state) {
      if (state.status === 'authenticated') state.sessionExpired = true
      state.status = 'anonymous'
      state.accessToken = null
      state.user = null
    },
    clearExpiredNotice(state) {
      state.sessionExpired = false
    },
  },
})

export const authActions = authSlice.actions
export default authSlice.reducer

type WithAuth = { auth: AuthState }
export const selectIsAuthenticated = (s: WithAuth) => s.auth.status === 'authenticated'
export const selectUser = (s: WithAuth) => s.auth.user
export const selectAuthStatus = (s: WithAuth) => s.auth.status
export const selectRoles = (s: WithAuth) => s.auth.user?.roles ?? []
