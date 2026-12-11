export function observeSelectionToolbar(editorView, { from, to }, toolbar, layout) {
  const viewport = toolbar.ownerDocument.defaultView
  const position = () => {
    const a = editorView.coordsAtPos(from), b = editorView.coordsAtPos(to)
    toolbar.style.left = Math.max(145, Math.min(viewport.innerWidth - 145, (a.left + b.right) / 2)) + 'px'
    toolbar.style.top = Math.max(46, Math.min(a.top, b.top) - 39) + 'px'
  }
  position()
  const observer = new viewport.ResizeObserver(position)
  layout.forEach(element => observer.observe(element))
  viewport.addEventListener('resize', position)
  return () => {
    observer.disconnect()
    viewport.removeEventListener('resize', position)
  }
}
