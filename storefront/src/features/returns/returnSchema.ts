import { z } from 'zod'
import type { ReturnCreateBody, ReturnOptions } from './types'

export const MAX_COMMENTS = 1000

/** Raw form values: selects and radios are strings; `toReturnBody` converts them. */
export interface ReturnFormValues {
  orderItemId: string
  quantity: string
  type: 'RETURN' | 'EXCHANGE'
  reason: string
  comments: string
}

/**
 * Validation of the request form against what `GET /orders/{n}/return-options` allows: a returnable line, a quantity
 * from 1 to what is still returnable, a reason from the server's list, comments (required for OTHER, at most 1000).
 */
export function makeReturnSchema(options: ReturnOptions) {
  return z
    .object({
      // A radio group with nothing selected reads as null, which is also "nothing chosen".
      orderItemId: z.string('Choose the item you want to send back').min(1, 'Choose the item you want to send back'),
      quantity: z.string().min(1, 'Choose how many'),
      type: z.enum(['RETURN', 'EXCHANGE']),
      reason: z.string().min(1, 'Choose a reason'),
      comments: z.string().max(MAX_COMMENTS, `Please keep your comments under ${MAX_COMMENTS} characters`),
    })
    .superRefine((v, ctx) => {
      const item = options.items.find((i) => String(i.orderItemId) === v.orderItemId)
      if (v.orderItemId && (!item || item.returnableQuantity < 1)) {
        ctx.addIssue({ code: 'custom', path: ['orderItemId'], message: 'This item cannot be returned any more' })
      }
      const qty = Number(v.quantity)
      if (v.quantity && (!Number.isInteger(qty) || qty < 1)) {
        ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'Enter a quantity of at least 1' })
      } else if (item && qty > item.returnableQuantity) {
        ctx.addIssue({ code: 'custom', path: ['quantity'], message: `You can return at most ${item.returnableQuantity}` })
      }
      if (v.reason && !options.reasons.some((r) => r.code === v.reason)) {
        ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Choose a reason from the list' })
      }
      if (v.reason === 'OTHER' && v.comments.trim() === '') {
        ctx.addIssue({ code: 'custom', path: ['comments'], message: 'Please tell us more when the reason is "Other"' })
      }
    })
}

export function toReturnBody(values: ReturnFormValues): ReturnCreateBody {
  const comments = values.comments.trim()
  return {
    orderItemId: Number(values.orderItemId),
    quantity: Number(values.quantity),
    type: values.type,
    reason: values.reason,
    comments: comments || undefined,
  }
}
