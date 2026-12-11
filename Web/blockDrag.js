import { NodeSelection, Selection } from '@tiptap/pm/state'
import { animatePositions, capturePositions } from './motion.js'

export function blockElements(view) {
  const { HTMLElement } = view.dom.ownerDocument.defaultView
  const entries = []
  view.state.doc.forEach((node, pos) => {
    const element = view.nodeDOM(pos)
    if (element instanceof HTMLElement) entries.push([node, element])
  })
  return entries
}

export function blockDropIndex(bounds, source, y) {
  const next = bounds.findIndex(({ top, bottom }) => y < (top + bottom) / 2)
  const boundary = next === -1 ? bounds.length : next
  return boundary > source ? boundary - 1 : boundary
}

export function reorderBlock(state, source, destination) {
  const { doc } = state
  if (source === destination || Math.min(source, destination) < 0 ||
      Math.max(source, destination) >= doc.childCount) return null
  let start = 0, insert = 0
  doc.forEach((node, pos, index) => {
    if (index === source) start = pos
    if (index === destination) insert = pos + (destination > source ? node.nodeSize : 0)
  })
  const block = doc.child(source)
  const tr = state.tr.delete(start, start + block.nodeSize)
  const target = tr.mapping.map(insert)
  tr.insert(target, block)
  const selection = block.isAtom && NodeSelection.isSelectable(block)
    ? NodeSelection.create(tr.doc, target)
    : Selection.near(tr.doc.resolve(target + 1))
  return tr.setSelection(selection).setMeta('uiEvent', 'drop')
}

export function installBlockDrag(editor, host, scroller, onStart) {
  const { view } = editor
  const document = host.ownerDocument
  const grip = document.createElement('div')
  grip.className = 'block-grip'
  grip.textContent = '⠿'
  grip.draggable = true
  grip.hidden = true
  grip.setAttribute('aria-label', 'Drag block')
  const marker = document.createElement('div')
  marker.className = 'block-drop-marker'
  marker.hidden = true
  host.append(grip, marker)

  let hovered = null
  let drag = null
  const hideGrip = () => { grip.hidden = true; hovered = null }
  const leave = () => { if (!drag) hideGrip() }

  function hover(event) {
    if (drag || grip.contains(event.target)) return
    if (!editor.isEditable || event.pointerType === 'touch') { hideGrip(); return }
    const hostBounds = host.getBoundingClientRect()
    if (!host.contains(event.target) && event.clientX >= hostBounds.left) { hideGrip(); return }
    const y = event.clientY
    const entry = blockElements(view).find(([, element]) => {
      const { top, bottom } = element.getBoundingClientRect()
      return y >= top && y < bottom
    })
    if (!entry) { hideGrip(); return }
    hovered = entry[1]
    grip.style.top = hovered.getBoundingClientRect().top - hostBounds.top + 'px'
    grip.hidden = false
  }

  function begin(event) {
    const entries = blockElements(view)
    const source = entries.findIndex(([, element]) => element === hovered)
    const doc = view.state.doc
    if (!event.dataTransfer || !editor.isEditable || source < 0 || entries.length !== doc.childCount || entries.length < 2) {
      event.preventDefault()
      return
    }

    const { top } = host.getBoundingClientRect()
    const bounds = entries.map(([, element]) => {
      const rect = element.getBoundingClientRect()
      return { top: rect.top - top, bottom: rect.bottom - top }
    })
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/x-ernest-block', 'block')
    event.dataTransfer.setDragImage(hovered, 0, 0)
    drag = {
      doc, entries, source, bounds, destination: source, shifts: new Map(), sourceFade: null,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      easing: getComputedStyle(host).getPropertyValue('--ease').trim(),
    }
    host.dataset.reordering = ''
    onStart()
  }

  function preview(destination) {
    if (destination === drag.destination) return
    const { entries, bounds, source, shifts, reduced, easing } = drag
    const start = Math.min(source, destination, drag.destination)
    const end = Math.max(source, destination, drag.destination)
    const up = destination < source
    const gap = destination === source || reduced ? 0 : up
      ? bounds[source].bottom - bounds[source - 1].bottom
      : bounds[source + 1].top - bounds[source].top
    for (let i = start; i <= end; i++) {
      const element = entries[i][1]
      const shift = up && i >= destination && i < source ? gap
        : i > source && i <= destination ? -gap : 0
      const previous = shifts.get(element)
      if (shift === (previous?.offset ?? 0)) continue
      const transform = getComputedStyle(element).transform
      previous?.animation.cancel()
      const animation = element.animate([{ transform }, { transform: `translateY(${shift}px)` }],
        { duration: 180, easing, fill: 'forwards' })
      shifts.set(element, { offset: shift, animation })
    }
    drag.destination = destination
    marker.hidden = destination === source
    if (!marker.hidden) {
      const boundary = up ? destination : destination + 1
      const previous = bounds[boundary - 1]?.bottom
      const next = bounds[boundary]?.top
      const edge = previous == null ? next : next == null ? previous : (previous + next) / 2
      marker.style.top = edge + (up ? gap / 2 : -gap / 2) + 'px'
    }
  }

  function end() {
    if (!drag) return
    delete host.dataset.reordering
    for (const { animation } of drag.shifts.values()) animation.cancel()
    drag.sourceFade?.cancel()
    drag = null
    marker.hidden = true
    hideGrip()
  }

  function over(event) {
    if (!drag) return
    if (!host.contains(event.target)) { preview(drag.source); return }
    event.preventDefault()
    event.stopPropagation()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    drag.sourceFade ??= drag.entries[drag.source][1].animate({ opacity: drag.reduced ? 0.3 : 0 },
      { duration: 0, fill: 'forwards' })
    preview(blockDropIndex(drag.bounds, drag.source, event.clientY - host.getBoundingClientRect().top))
  }

  function drop(event) {
    if (!drag) return
    const { doc, source, entries } = drag
    if (!host.contains(event.target) || !editor.isEditable || view.state.doc !== doc) { end(); return }
    event.preventDefault()
    event.stopPropagation()
    const destination = blockDropIndex(drag.bounds, source, event.clientY - host.getBoundingClientRect().top)
    const transaction = reorderBlock(view.state, source, destination)
    const before = transaction && capturePositions(entries, 'top')
    end()
    if (!transaction) return
    view.dispatch(transaction)
    animatePositions(before, blockElements(view), 'top')
    view.focus()
  }

  function updated({ transaction }) {
    if (!transaction.docChanged) return
    end()
    hideGrip()
  }

  scroller.addEventListener('pointermove', hover)
  scroller.addEventListener('pointerleave', leave)
  grip.addEventListener('dragstart', begin)
  document.addEventListener('dragover', over, true)
  document.addEventListener('drop', drop, true)
  document.addEventListener('dragend', end, true)
  editor.on('transaction', updated)
  return () => {
    end()
    scroller.removeEventListener('pointermove', hover)
    scroller.removeEventListener('pointerleave', leave)
    grip.removeEventListener('dragstart', begin)
    document.removeEventListener('dragover', over, true)
    document.removeEventListener('drop', drop, true)
    document.removeEventListener('dragend', end, true)
    editor.off('transaction', updated)
    grip.remove()
    marker.remove()
  }
}
