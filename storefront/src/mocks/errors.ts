import type { FieldError } from '../types/api'

/** Thrown by mock handlers and services; the route wrapper turns it into the `{ success: false, error }` envelope. */
export class ApiFail extends Error {
  status: number
  code: string
  fieldErrors: FieldError[]

  constructor(status: number, code: string, message: string, fieldErrors: FieldError[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export const notFound = (code: string, message: string) => new ApiFail(404, code, message)
export const conflict = (code: string, message: string) => new ApiFail(409, code, message)
export const badRequest = (code: string, message: string) => new ApiFail(400, code, message)
/** `BusinessRuleException`: HTTP 422 with a stable code. */
export const business = (code: string, message: string) => new ApiFail(422, code, message)
export const fieldError = (field: string, message: string): FieldError => ({ field, message })
export const invalid = (...fieldErrors: FieldError[]) => new ApiFail(400, 'VALIDATION_FAILED', 'Validation failed', fieldErrors)
