import { createSlice } from '@reduxjs/toolkit'

/** Placeholder reducer so the store key `account` exists; the owning task adds its state here (do not edit app/store.ts). */
const slice = createSlice({ name: 'account', initialState: {} as Record<string, never>, reducers: {} })

export default slice.reducer
