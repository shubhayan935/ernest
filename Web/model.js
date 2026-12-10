export const colors = ['Gray', 'Brown', 'Orange', 'Yellow', 'Olive', 'Ink', 'Purple', 'Pink', 'Red']

export function splitSearch(value) {
  const match = /\[([^\]]+)\]/.exec(value)
  return match ? { hint: match[1], query: (value.slice(0, match.index) + value.slice(match.index + match[0].length)).trim() }
    : { query: value.trim(), hint: '' }
}

export function parentOf(id) {
  const parts = id.split('/')
  parts.pop()
  return parts.length ? parts.join('/') + '.md' : ''
}

export function isPageOrChild(id, page) {
  return id === page || id.startsWith(page.slice(0, -3) + '/')
}

export function removePageFromTrail(trail, index, page) {
  const retained = trail.filter(id => !isPageOrChild(id, page))
  const throughCursor = trail.slice(0, index + 1).filter(id => !isPageOrChild(id, page)).length
  return { trail: retained, index: Math.max(retained.length ? 0 : -1, throughCursor - 1) }
}

export function mapCommentRange(range, transactions) {
  if (!range) return null
  let { from, to } = range
  for (const { mapping } of transactions) {
    const start = mapping.mapResult(from, 1)
    const end = mapping.mapResult(to, -1)
    if (start.deleted && end.deleted) return null
    from = start.pos
    to = end.pos
    if (from >= to) return null
  }
  return { from, to }
}

export function menuPosition({ x, y }, width, height, viewportWidth, viewportHeight) {
  const inset = 8
  const place = (anchor, size, viewport) =>
    Math.max(inset, Math.min(viewport - size - inset, anchor + size <= viewport - inset ? anchor : anchor - size))
  const left = place(x, width, viewportWidth)
  const top = place(y, height, viewportHeight)
  return {
    left, top,
    origin: Math.max(0, Math.min(x - left, width)) + 'px ' + Math.max(0, Math.min(y - top, height)) + 'px',
  }
}

export function reorderTabs(tabs, from, target, pastMiddle) {
  const start = tabs.indexOf(from), end = tabs.indexOf(target)
  if (start < 0 || end < 0 || start === end || pastMiddle !== (start < end)) return tabs
  const next = [...tabs]
  next.splice(start, 1)
  next.splice(end, 0, from)
  return next
}

export function deleteCanvasSelection(nodes, edges) {
  const selected = new Set(nodes.filter(node => node.selected).map(node => node.id))
  return {
    nodes: nodes.filter(node => !selected.has(node.id)),
    edges: edges.filter(edge => !edge.selected && !selected.has(edge.source) && !selected.has(edge.target)),
  }
}

export function canvasConnectionDrop(event, { isValid, fromHandle }, pane) {
  if (isValid || fromHandle?.type !== 'source' || !pane) return
  const pointer = event.type === 'mouseup' ? event : event.type === 'touchend' ? event.changedTouches[0] : null
  if (!pointer) return
  const { clientX: x, clientY: y } = pointer
  if (pane.ownerDocument.elementFromPoint(x, y) !== pane) return
  return { point: { x, y }, connection: { source: fromHandle.nodeId, sourceHandle: fromHandle.id } }
}

export function layoutCanvas(nodes, edges) {
  const levels = new Map(nodes.map(node => [node.id, 0]))
  const visited = new Set()
  const queue = nodes.filter(node => !edges.some(edge => edge.target === node.id))
  function visit(node) {
    if (!node || visited.has(node.id)) return
    visited.add(node.id)
    for (const edge of edges.filter(edge => edge.source === node.id)) {
      if (visited.has(edge.target) || !levels.has(edge.target)) continue
      levels.set(edge.target, Math.max(levels.get(edge.target), levels.get(node.id) + 1))
      queue.push(nodes.find(candidate => candidate.id === edge.target))
    }
  }
  while (queue.length) visit(queue.shift())
  for (const node of nodes) {
    visit(node)
    while (queue.length) visit(queue.shift())
  }
  const columns = []
  for (const node of nodes) (columns[levels.get(node.id)] ??= []).push(node)
  let x = 24
  return columns.flatMap(column => {
    let y = 24
    const result = column.map(node => {
      const position = { x, y }
      y += (node.measured?.height ?? node.height ?? 70) + 42
      return { ...node, position }
    })
    x += Math.max(176, ...column.map(node => node.measured?.width ?? node.width ?? 176)) + 72
    return result
  })
}

export function snapshot(editor, comments, canvases) {
  const marks = []
  editor.state.doc.descendants((node, from) => {
    if (!node.isText) return
    for (const mark of node.marks) {
      if (['comment', 'highlight', 'textStyle'].includes(mark.type.name)) {
        marks.push({ from, to: from + node.nodeSize, type: mark.type.name, attrs: mark.attrs })
      }
    }
  })
  return { text: editor.getMarkdown(), marks, comments, canvases }
}
