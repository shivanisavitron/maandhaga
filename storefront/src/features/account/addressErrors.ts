import { ApiError } from '../../api/client'
import { errorMessage } from '../../api/errors'

/** Sentence for a failed address call (docs/api/auth.md: 404 NOT_FOUND, 422 ADDRESS_LIMIT_REACHED, 400 VALIDATION_FAILED). */
export function addressErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'NOT_FOUND') return 'That address no longer exists. The list has been refreshed.'
    if (error.code === 'ADDRESS_LIMIT_REACHED') return 'You have reached the maximum number of saved addresses (20). Delete one to add another.'
  }
  return errorMessage(error, 'Something went wrong. Please try again.')
}
