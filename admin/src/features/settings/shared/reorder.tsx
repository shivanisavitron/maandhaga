import { IconButton } from '../../../components/common/ui'

interface ReorderButtonsProps {
  index: number
  count: number
  /** Used in the accessible names, e.g. the banner title. */
  name: string
  busy?: boolean
  onMove: (delta: -1 | 1) => void
}

/** Up/down buttons (keyboard accessible); disabled at the ends or while a reorder is being saved. */
export function ReorderButtons({ index, count, name, busy, onMove }: ReorderButtonsProps) {
  return (
    <span className="inline-flex">
      <IconButton icon="arrowUp" label={`Move up ${name}`} disabled={busy || index === 0} onClick={() => onMove(-1)} />
      <IconButton icon="arrowDown" label={`Move down ${name}`} disabled={busy || index === count - 1} onClick={() => onMove(1)} />
    </span>
  )
}
