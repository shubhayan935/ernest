import { TextSelection } from '@tiptap/pm/state'

export function observeSelectionToolbar(editorView, toolbar, layout) {
  const viewport = toolbar.ownerDocument.defaultView
  const position = () => {
    const { doc, selection } = editorView.state
    if (editorView.isDestroyed || !(selection instanceof TextSelection) || selection.empty ||
        selection.from < 0 || selection.to > doc.content.size) {
      toolbar.style.visibility = 'hidden'
      return
    }
    const { from, to } = selection
    const a = editorView.coordsAtPos(from), b = editorView.coordsAtPos(to)
    toolbar.style.left = Math.max(145, Math.min(viewport.innerWidth - 145, (a.left + b.right) / 2)) + 'px'
    toolbar.style.top = Math.max(46, Math.min(a.top, b.top) - 39) + 'px'
    toolbar.style.visibility = ''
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
