import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { authActions } from '../auth/slice'

export interface ReviewsState {
  /**
   * Products the signed-in customer reviewed (or learned they had already reviewed) in this session. There is no
   * "my reviews" endpoint, so this only lets the order page say "Review submitted" instead of offering the form
   * again; the server still enforces one review per product (409 REVIEW_ALREADY_EXISTS).
   */
  reviewedProductIds: number[]
}

const initialState: ReviewsState = { reviewedProductIds: [] }

const slice = createSlice({
  name: 'reviews',
  initialState,
  reducers: {
    productReviewed(state, action: PayloadAction<number>) {
      if (!state.reviewedProductIds.includes(action.payload)) state.reviewedProductIds.push(action.payload)
    },
  },
  extraReducers: (builder) => {
    builder.addCase(authActions.signedOut, () => initialState).addCase(authActions.sessionExpired, () => initialState)
  },
})

export const reviewsActions = slice.actions
export default slice.reducer
