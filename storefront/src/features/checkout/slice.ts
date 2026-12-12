import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { toApiError } from '../../api/client'
import type { Order, PaymentMethod } from '../../types/checkout'
import { checkoutApi } from './api'
import { checkoutErrorMessage } from './checkoutErrors'
import { attemptFingerprint, failureEndsAttempt, keyForAttempt, type Attempt } from './idempotency'

export type CheckoutStep = 'details' | 'address' | 'review' | 'payment'
export const CHECKOUT_STEPS: readonly CheckoutStep[] = ['details', 'address', 'review', 'payment']

/** Serializable failure of a placement attempt (what the payment step renders). */
export interface PlaceFailure {
  status: number
  code: string
  message: string
}

export interface CheckoutState {
  step: CheckoutStep
  addressId: number | null
  paymentMethod: PaymentMethod
  /** Optional delivery note sent as `customerNote` (max 500). */
  note: string
  /** The `Idempotency-Key` of the order attempt in flight or awaiting a retry; null when there is none. */
  attempt: Attempt | null
  placing: boolean
  failure: PlaceFailure | null
  /** The order placed by this session's last successful checkout (the confirmation page reads it). */
  lastOrder: Order | null
}

const initialState: CheckoutState = {
  step: 'details',
  addressId: null,
  paymentMethod: 'COD',
  note: '',
  attempt: null,
  placing: false,
  failure: null,
  lastOrder: null,
}

type ThunkConfig = { state: { checkout: CheckoutState }; rejectValue: PlaceFailure }

/**
 * Places the order for the current cart. One `Idempotency-Key` per attempt (see idempotency.ts): a retry of the same
 * attempt (network error, 5xx, same address / method / note) reuses it, a refused attempt (4xx) or a changed checkout
 * gets a new one. A second dispatch while one is running is ignored (double click).
 */
export const placeOrder = createAsyncThunk<Order, void, ThunkConfig>(
  'checkout/placeOrder',
  async (_, { dispatch, getState, rejectWithValue }) => {
    const { addressId, paymentMethod, note, attempt: current } = getState().checkout
    if (addressId === null) return rejectWithValue({ status: 0, code: 'ADDRESS_NOT_FOUND', message: checkoutErrorMessage('ADDRESS_NOT_FOUND', undefined) })
    const attempt = keyForAttempt(current, attemptFingerprint(addressId, paymentMethod, note))
    dispatch(checkoutSlice.actions.attemptStored(attempt))
    try {
      const customerNote = note.trim()
      return await checkoutApi.placeOrder({ addressId, paymentMethod, ...(customerNote ? { customerNote } : {}) }, attempt.key)
    } catch (e) {
      const err = toApiError(e)
      if (failureEndsAttempt(err.status)) dispatch(checkoutSlice.actions.attemptCleared())
      return rejectWithValue({ status: err.status, code: err.code, message: checkoutErrorMessage(err.code, err.message, err.status) })
    }
  },
  { condition: (_, { getState }) => !getState().checkout.placing },
)

export const checkoutSlice = createSlice({
  name: 'checkout',
  initialState,
  reducers: {
    stepChanged(state, action: PayloadAction<CheckoutStep>) {
      state.step = action.payload
      state.failure = null
    },
    addressSelected(state, action: PayloadAction<number | null>) {
      state.addressId = action.payload
      state.failure = null
    },
    methodSelected(state, action: PayloadAction<PaymentMethod>) {
      state.paymentMethod = action.payload
      state.failure = null
    },
    noteChanged(state, action: PayloadAction<string>) {
      state.note = action.payload.slice(0, 500)
    },
    attemptStored(state, action: PayloadAction<Attempt>) {
      state.attempt = action.payload
    },
    attemptCleared(state) {
      state.attempt = null
    },
    failureDismissed(state) {
      state.failure = null
    },
    /** Back to a clean checkout (keeps `lastOrder` so the confirmation page still shows it). */
    reset(state) {
      return { ...initialState, lastOrder: state.lastOrder }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(placeOrder.pending, (state) => {
        state.placing = true
        state.failure = null
      })
      .addCase(placeOrder.fulfilled, (state, action) => {
        state.placing = false
        state.lastOrder = action.payload
        state.attempt = null
        state.step = 'details'
        state.addressId = null
        state.note = ''
        state.failure = null
      })
      .addCase(placeOrder.rejected, (state, action) => {
        state.placing = false
        // `condition` cancellations (a second click) carry no payload and must not show an error.
        if (action.payload) state.failure = action.payload
      })
  },
})

export const checkoutActions = checkoutSlice.actions
export default checkoutSlice.reducer
