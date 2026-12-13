const encoder = new TextEncoder()

export function compactHistory(undo, redo) {
  const seen = new Set()
  let remaining = 256 * 1024
  function trim(history) {
    const kept = []
    for (const entry of history.slice(-12).reverse()) {
      const json = JSON.stringify(entry)
      if (seen.has(json)) continue
      const size = encoder.encode(json).length
      if (size > remaining) break
      seen.add(json)
      remaining -= size
      kept.push(entry)
    }
    return kept.reverse()
  }
  return { undo: trim(undo), redo: trim(redo) }
}
