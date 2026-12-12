import type { AuthResponse, UserDto } from '../../types/api'
import type { Address, AddressInput } from '../../types/checkout'
import { api } from '../../api/client'
import { addressApi } from '../checkout/api'

/** Profile and address endpoints (docs/api/auth.md). Listing and creating addresses reuse the checkout module. */
export const accountApi = {
  /** `phone: ''` clears the number. The e-mail address cannot be changed. */
  updateProfile: (name: string, phone: string) => api.put<UserDto>('/me', { name, phone }),
  /** Signs the other sessions out and returns a fresh session (new access token, rotated cookie) for the caller. */
  changePassword: (currentPassword: string, newPassword: string) => api.put<AuthResponse>('/me/password', { currentPassword, newPassword }),

  addresses: addressApi.list,
  createAddress: addressApi.create,
  updateAddress: (id: number, input: AddressInput) => api.put<Address>(`/me/addresses/${id}`, input),
  deleteAddress: (id: number) => api.delete<null>(`/me/addresses/${id}`),
  setDefaultAddress: (id: number) => api.patch<Address>(`/me/addresses/${id}/default`),
}
