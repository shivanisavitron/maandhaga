import { useState } from 'react'
import { useQuery, type QueryState } from '../../hooks/useQuery'
import { dashboardApi } from './api'
import type { SalesRange, SalesSeries } from './types'

export interface SalesState {
  range: SalesRange
  setRange: (range: SalesRange) => void
  query: QueryState<SalesSeries>
  /** The series of the selected range (never the previous range's data while the new one loads). */
  series: SalesSeries | undefined
}

/** One sales request shared by the chart and the best-seller list (the API returns both for the same window). */
export function useSales(): SalesState {
  const [range, setRange] = useState<SalesRange>('7d')
  const query = useQuery((signal) => dashboardApi.sales(range, signal), range)
  const series = query.data && query.data.range === range ? query.data : undefined
  return { range, setRange, query, series }
}
