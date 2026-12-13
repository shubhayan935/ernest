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
  const source = document.createElement(displayMode ? 'textarea' : 'input')
  source.className = 'math-source'
  source.setAttribute('aria-label', 'LaTeX source')
  source.placeholder = 'LaTeX'
  source.spellcheck = false
  source.autocapitalize = 'off'
  source.setAttribute('autocorrect', 'off')
  source.hidden = true
  dom.append(formula, source)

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
    source.value = node.attrs.latex
    source.hidden = false
    if (displayMode) source.rows = Math.min(8, source.value.split('\n').length)
    source.focus()
  })
  source.addEventListener('input', () => {
    if (displayMode) source.rows = Math.min(8, source.value.split('\n').length)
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
    update(next) {
      if (next.type !== node.type) return false
      if (next.attrs.latex !== node.attrs.latex) {
        render(next.attrs.latex)
        if (!source.hidden && (displayMode ? source.value : source.value.trim()) !== next.attrs.latex) {
          source.value = next.attrs.latex
          if (displayMode) source.rows = Math.min(8, source.value.split('\n').length)
        }
      }
      node = next
      return true
    },
  }
}
