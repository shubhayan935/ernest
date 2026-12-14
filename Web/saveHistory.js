import { ReplaceStep } from '@tiptap/pm/transform'

const encoder = new TextEncoder()

export function isTypingChange(transaction) {
  if (transaction.getMeta('uiEvent') || transaction.steps.length !== 1) return false
  const [step] = transaction.steps
  if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return false
  const from = transaction.before.resolve(step.from), to = transaction.before.resolve(step.to)
  if (!from.sameParent(to) || !from.parent.isTextblock) return false
  let textOnly = true
  step.slice.content.forEach(node => { textOnly &&= node.isText })
  from.parent.nodesBetween(from.parentOffset, to.parentOffset, node => { textOnly &&= node.isText })
  return textOnly
}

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
