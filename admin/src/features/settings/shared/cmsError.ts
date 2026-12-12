import { ApiError } from '../../../api/client'
import { errorMessage } from '../../../api/errors'

/** Message for a failed load or save; a 403 gets a plain explanation instead of the raw API text. */
export function cmsErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) {
    return 'Only a super admin can change this, and your account does not have that role (any more). Sign in again or ask a super admin.'
  }
  return errorMessage(error)
}
