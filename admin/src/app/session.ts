import { configureSession } from '../api/client'
import { authActions } from '../features/auth/slice'
import { isStaff } from '../utils/roles'
import type { AppStore } from './store'

/** Connects the axios client to the Redux auth state (token injection, rotation, expiry). */
export function wireSession(store: AppStore): void {
  configureSession({
    getToken: () => store.getState().auth.accessToken,
    onRefreshed: (auth) => {
      if (isStaff(auth.user)) store.dispatch(authActions.tokenRefreshed(auth))
      else store.dispatch(authActions.sessionExpired())
    },
    onSessionExpired: () => store.dispatch(authActions.sessionExpired()),
  })
}
