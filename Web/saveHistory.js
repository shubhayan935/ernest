const encoder = new TextEncoder()

export function compactHistory(undo, redo) {
  let remaining = 256 * 1024
  function trim(history) {
    const kept = []
    let previous
    for (const entry of history.slice(-12).reverse()) {
      const json = JSON.stringify(entry)
      if (json === previous) continue
      const size = encoder.encode(json).length
      if (size > remaining) break
      previous = json
      remaining -= size
      kept.push(entry)
    }
    return kept.reverse()
  }
  return { undo: trim(undo), redo: trim(redo) }
}
