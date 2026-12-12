import { useCallback, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { uiActions } from '../features/ui/slice'
import type { AppDispatch, RootState } from './store'

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()

/** `toast.success("Saved")`, `toast.error(...)`, `toast.info(...)`. */
export function useToast() {
  const dispatch = useAppDispatch()
  const success = useCallback((message: string) => dispatch(uiActions.toastAdded('success', message)), [dispatch])
  const error = useCallback((message: string) => dispatch(uiActions.toastAdded('error', message)), [dispatch])
  const info = useCallback((message: string) => dispatch(uiActions.toastAdded('info', message)), [dispatch])
  return useMemo(() => ({ success, error, info }), [success, error, info])
}
