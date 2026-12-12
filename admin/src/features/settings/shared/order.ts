/** Returns a new array with the item at `index` moved by `delta` (-1 up, +1 down); an unchanged copy when out of range. */
export function moveItem<T>(items: readonly T[], index: number, delta: number): T[] {
  const to = index + delta
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return items.slice()
  const next = items.slice()
  const [item] = next.splice(index, 1)
  next.splice(to, 0, item)
  return next
}
