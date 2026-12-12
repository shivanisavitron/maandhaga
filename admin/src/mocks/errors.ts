/** Failures a mock handler can throw: they become the API's error envelope with the same status and code. */
import type { FieldError } from '../types/api'

export class ApiFail extends Error {
  status: number
  code: string
  fieldErrors: FieldError[]

  constructor(status: number, code: string, message: string, fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiFail'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export const notFound = (code: string, message: string) => new ApiFail(404, code, message)
export const conflict = (code: string, message: string) => new ApiFail(409, code, message)
export const business = (code: string, message: string) => new ApiFail(422, code, message)
export const badRequest = (code: string, message: string) => new ApiFail(400, code, message)

/** 400 VALIDATION_FAILED with one field error per entry. */
export function invalid(...errors: FieldError[]): ApiFail {
  return new ApiFail(400, 'VALIDATION_FAILED', 'Validation failed', errors)
}
