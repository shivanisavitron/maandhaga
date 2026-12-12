import { configureSession } from '../api/client'
import { authActions } from '../features/auth/slice'
import type { AppStore } from './store'

/** Connects the axios client to the Redux auth state (token injection, rotation, expiry). Call once per store. */
export function wireSession(store: AppStore): void {
  configureSession({
    getToken: () => store.getState().auth.accessToken,
    onRefreshed: (auth) => store.dispatch(authActions.tokenRefreshed(auth)),
    onSessionExpired: () => store.dispatch(authActions.sessionExpired()),
  })
}
