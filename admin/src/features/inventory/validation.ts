import type { InventoryRow } from '../../types/catalog'

export interface AdjustErrors {
  delta?: string
  reason?: string
}

/** Pure validation of the adjust form (delta must be a non-zero integer, reason is mandatory, stock cannot drop below reserved). */
export function validateAdjustment(deltaText: string, reason: string, row: Pick<InventoryRow, 'onHand' | 'reserved'>): AdjustErrors {
  const errors: AdjustErrors = {}
  const t = deltaText.trim()
  if (t === '') errors.delta = 'Enter how many units to add (positive) or remove (negative).'
  else if (!/^[+-]?\d+$/.test(t)) errors.delta = 'Use a whole number, for example 5 or -3.'
  else {
    const delta = Number(t)
    if (delta === 0) errors.delta = 'The change cannot be zero.'
    else if (row.onHand + delta < row.reserved) errors.delta = `Stock cannot go below the ${row.reserved} reserved unit(s).`
    else if (row.onHand + delta < 0) errors.delta = 'Stock cannot go below zero.'
  }
  if (reason.trim() === '') errors.reason = 'A reason is required, for example "Damaged in storage".'
  else if (reason.trim().length > 255) errors.reason = 'At most 255 characters.'
  return errors
}
