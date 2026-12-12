import { createSlice } from '@reduxjs/toolkit'

/** Placeholder reducer so the store key `orders` exists; the owning task adds its state here (do not edit app/store.ts). */
const slice = createSlice({ name: 'orders', initialState: {} as Record<string, never>, reducers: {} })

export default slice.reducer
