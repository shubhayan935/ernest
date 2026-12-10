const animations = new WeakMap()

export function capturePositions(entries, axis) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  return new Map(entries.map(([key, element]) => [key, element.getBoundingClientRect()[axis]]))
}

export function animatePositions(before, entries, axis) {
  if (!before) return
  for (const [key, element] of entries) {
    animations.get(element)?.cancel()
    if (!before.has(key)) continue
    const distance = before.get(key) - element.getBoundingClientRect()[axis]
    if (Math.abs(distance) < 1) continue
    const translate = axis === 'left' ? 'translateX' : 'translateY'
    animations.set(element, element.animate([{ transform: `${translate}(${distance}px)` }, { transform: 'none' }],
      { duration: 180, easing: getComputedStyle(element).getPropertyValue('--ease').trim() }))
  }
}
