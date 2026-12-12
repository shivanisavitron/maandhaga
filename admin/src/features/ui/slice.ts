import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export type ToastTone = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  tone: ToastTone
  message: string
}

export interface UiState {
  toasts: Toast[]
}

let nextId = 1

const initialState: UiState = { toasts: [] }

export const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toastAdded: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts.push(action.payload)
        // Keep the stack short.
        if (state.toasts.length > 4) state.toasts.shift()
      },
      prepare(tone: ToastTone, message: string) {
        return { payload: { id: nextId++, tone, message } }
      },
    },
    toastDismissed(state, action: PayloadAction<number>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload)
    },
  },
})

export const uiActions = uiSlice.actions
export default uiSlice.reducer
