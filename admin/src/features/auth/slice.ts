import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { authApi } from '../../api/auth'
import { ApiError, refreshSession } from '../../api/client'
import type { AuthResponse, UserDto } from '../../types/api'
import { isStaff } from '../../utils/roles'

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous'

export interface AuthState {
  status: AuthStatus
  /** In memory only (never localStorage). Lost on reload, then restored by a silent refresh. */
  accessToken: string | null
  user: UserDto | null
  /** True when a running session ended (refresh failed): the login page explains it. */
  sessionExpired: boolean
}

const initialState: AuthState = { status: 'unknown', accessToken: null, user: null, sessionExpired: false }

/** Restore the session after a page load via the refresh cookie. Never throws. */
export const bootstrapSession = createAsyncThunk('auth/bootstrap', async (_: void, { dispatch }) => {
  try {
    const auth = await refreshSession()
    if (isStaff(auth.user)) {
      dispatch(authSlice.actions.sessionStarted(auth))
    } else {
      // A customer session (shared cookie with the storefront in dev): leave it alone, just do not enter.
      dispatch(authSlice.actions.signedOut())
    }
  } catch {
    dispatch(authSlice.actions.signedOut())
  }
})

export const LOGIN_NOT_STAFF = 'NOT_STAFF'

export const login = createAsyncThunk<void, { email: string; password: string }, { rejectValue: { code: string; message: string } }>(
  'auth/login',
  async ({ email, password }, { dispatch, rejectWithValue }) => {
    try {
      const auth = await authApi.login(email.trim(), password)
      if (!isStaff(auth.user)) {
        // Revoke the customer session the server just opened for us.
        await authApi.logout().catch(() => undefined)
        return rejectWithValue({
          code: LOGIN_NOT_STAFF,
          message: 'This account is a customer account. Only admin staff can sign in to the admin console.',
        })
      }
      dispatch(authSlice.actions.sessionStarted(auth))
    } catch (e) {
      if (e instanceof ApiError) return rejectWithValue({ code: e.code, message: e.message })
      return rejectWithValue({ code: 'UNKNOWN', message: 'Could not sign in. Please try again.' })
    }
  },
)

export const logout = createAsyncThunk('auth/logout', async (_: void, { dispatch }) => {
  try {
    await authApi.logout()
  } catch {
    // The local session is cleared regardless; a stale cookie is revoked server-side on expiry.
  }
  dispatch(authSlice.actions.signedOut())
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
    /** Silent token rotation: keep the session, swap the token and refresh the user. */
    tokenRefreshed(state, action: PayloadAction<AuthResponse>) {
      state.accessToken = action.payload.accessToken
      state.user = action.payload.user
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
