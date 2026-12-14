const encoder = new TextEncoder()

export function recordEdit(session, now) {
  session.dirty = true
  session.dirtySince ||= now
  session.latestEditAt = now
}

export function takeEditTiming(session) {
  const { dirtySince: first, latestEditAt: last, editAt: previous } = session
  session.dirty = false
  session.dirtySince = 0
  return first ? { last, startsGroup: !previous || first - previous > 650 } : null
}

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
