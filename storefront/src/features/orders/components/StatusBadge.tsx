import { cn } from '../../../utils/cn'
import type { Tone } from '../status'

const TONES: Record<Tone, string> = {
  neutral: 'border-nude bg-beige text-charcoal',
  progress: 'border-charcoal bg-brand-white text-charcoal',
  success: 'border-success bg-brand-white text-success',
  danger: 'border-danger bg-brand-white text-danger',
}

/** Small outlined status chip. Red and green are used only for semantic states (cancelled / rejected, delivered / refunded). */
export function StatusBadge({ label, tone = 'neutral', className }: { label: string; tone?: Tone; className?: string }) {
  return <span className={cn('inline-flex items-center border px-2.5 py-1 text-[0.6875rem] font-medium uppercase tracking-[0.12em]', TONES[tone], className)}>{label}</span>
}
