/** Shared API contract types (docs/common.md, docs/api/*.md). Keys whose value is null are omitted by the server. */

export interface FieldError {
  field: string
  message: string
}

export interface ApiErrorBody {
  code: string
  message: string
  fieldErrors?: FieldError[] | null
}

export interface ApiEnvelope<T> {
  success: boolean
  data: T | null
  error: ApiErrorBody | null
  timestamp?: string
}

export interface PageResponse<T> {
  items: T[]
  /** 0-based */
  page: number
  size: number
  totalItems: number
  totalPages: number
}

export type Role = 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN'

export interface UserDto {
  id: number
  name: string
  email: string
  phone?: string
  roles: Role[]
  emailVerified: boolean
  createdAt: string
}

export interface AuthResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: UserDto
}
