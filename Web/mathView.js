import { Selection } from '@tiptap/pm/state'
import katex from 'katex'

export function mathView({ node, editor, getPos }) {
  const displayMode = node.isBlock
  const dom = document.createElement(displayMode ? 'div' : 'span')
  dom.className = displayMode ? 'math-block' : 'math-inline'
  dom.contentEditable = 'false'

  const formula = document.createElement('button')
  formula.type = 'button'
  formula.className = 'math-formula'
  formula.setAttribute('aria-label', displayMode ? 'Edit math block' : 'Edit inline math')
  const source = document.createElement('textarea')
  source.className = 'math-source'
  source.rows = 1
  source.setAttribute('aria-label', 'LaTeX source')
  source.placeholder = 'LaTeX'
  source.spellcheck = false
  source.autocapitalize = 'off'
  source.setAttribute('autocorrect', 'off')
  source.hidden = true
  dom.append(formula, source)

  let sourceWidth
  function fitSource() {
    source.style.height = 'auto'
    source.style.height = source.scrollHeight + 'px'
  }
  const sourceResize = new ResizeObserver(([entry]) => {
    if (source.hidden || entry.contentRect.width === sourceWidth) return
    sourceWidth = entry.contentRect.width
    fitSource()
  })

  function render(latex) {
    formula.classList.remove('math-hint')
    if (latex.trim()) {
      try {
        katex.render(latex, formula, { displayMode, trust: false, maxExpand: 1000, maxSize: 30 })
        return
      } catch (error) {
        if (!(error instanceof katex.ParseError)) throw error
      }
    }
    formula.classList.add('math-hint')
    formula.textContent = latex.trim() ? 'Invalid LaTeX' : 'Add LaTeX'
  }
  render(node.attrs.latex)

  formula.addEventListener('click', () => {
    if (!editor.isEditable) return
    const pos = getPos()
    if (displayMode && typeof pos === 'number') editor.commands.setNodeSelection(pos)
    source.value = node.attrs.latex
    source.hidden = false
    fitSource()
    sourceWidth = undefined
    sourceResize.observe(source)
    source.focus()
  })
  source.addEventListener('input', () => {
    if (!displayMode && source.value.includes('\n')) {
      const { selectionStart, selectionEnd } = source
      source.value = source.value.replaceAll('\n', ' ')
      source.setSelectionRange(selectionStart, selectionEnd)
    }
    fitSource()
    const latex = displayMode ? source.value : source.value.trim()
    const pos = getPos()
    if (typeof pos !== 'number' || !editor.isEditable) return
    if (!displayMode && !latex) {
      render(latex)
    } else if (latex !== node.attrs.latex) {
      editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, 'latex', latex))
    }
  })
  source.addEventListener('blur', () => {
    source.hidden = true
    sourceResize.disconnect()
    const pos = getPos()
    if (!displayMode && !source.value.trim() && typeof pos === 'number' && editor.isEditable) {
      editor.view.dispatch(editor.state.tr.delete(pos, pos + node.nodeSize))
      return
    }
    render(node.attrs.latex)
  })
  source.addEventListener('keydown', event => {
    if (event.isComposing || (event.key !== 'Escape' && (displayMode || event.key !== 'Enter'))) return
    event.preventDefault()
    event.stopPropagation()
    const pos = getPos()
    if (typeof pos === 'number') {
      const { state } = editor
      const selection = Selection.near(state.doc.resolve(pos + node.nodeSize))
      editor.view.dispatch(state.tr.setSelection(selection).scrollIntoView())
    }
    editor.view.focus()
  })

  return {
    dom,
    ignoreMutation: () => true,
    stopEvent: event => dom.contains(event.target),
    destroy: () => sourceResize.disconnect(),
    update(next) {
      if (next.type !== node.type) return false
      if (next.attrs.latex !== node.attrs.latex) {
        render(next.attrs.latex)
        if (!source.hidden && (displayMode ? source.value : source.value.trim()) !== next.attrs.latex) {
          source.value = next.attrs.latex
          fitSource()
        }
      }
      node = next
      return true
    },
  }
}
