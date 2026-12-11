import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '@tiptap/core'
import { loadAnnotatedMarkdown } from './annotations.js'
import { markdownExtensions } from './markdown.js'
import { observeSelectionToolbar } from './selectionToolbar.js'

function createEditor(text) {
  return new Editor({
    element: null,
    extensions: markdownExtensions,
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
  })
}

test('the toolbar remeasures the same selection when editor layout or viewport changes', () => {
  const layout = [{}, {}, {}]
  const observed = []
  let layoutChange, x = 180
  const viewport = Object.assign(new EventTarget(), {
    innerWidth: 800,
    ResizeObserver: class {
      constructor(callback) { layoutChange = callback }
      observe(element) { observed.push(element) }
      disconnect() { observed.length = 0 }
    },
  })
  const toolbar = { ownerDocument: { defaultView: viewport }, style: {} }
  const editor = createEditor('Words in a paragraph with at least thirty characters.')
  editor.commands.setTextSelection({ from: 10, to: 30 })
  const editorView = { get state() { return editor.state }, coordsAtPos: pos => ({ left: x + pos, right: x + pos, top: 160 }) }
  const stop = observeSelectionToolbar(editorView, toolbar, layout)
  assert.deepEqual(toolbar.style, { left: '200px', top: '121px', visibility: '' })
  assert.deepEqual(observed, layout)

  x += 80
  layoutChange()
  assert.equal(toolbar.style.left, '280px')

  viewport.innerWidth = 400
  viewport.dispatchEvent(new Event('resize'))
  assert.equal(toolbar.style.left, '255px')
  stop()
  assert.deepEqual(observed, [])
  x = 140
  viewport.dispatchEvent(new Event('resize'))
  assert.equal(toolbar.style.left, '255px')
  editor.destroy()
})

test('the toolbar does not measure stale endpoints after restoring a shorter snapshot', () => {
  const editor = createEditor('Words in a paragraph with at least thirty characters.')
  editor.commands.setTextSelection({ from: 10, to: 30 })
  const viewport = Object.assign(new EventTarget(), {
    innerWidth: 800,
    ResizeObserver: class { disconnect() {} },
  })
  const toolbar = { ownerDocument: { defaultView: viewport }, style: {} }
  const measured = []
  const editorView = {
    get state() { return editor.state },
    coordsAtPos(pos) {
      measured.push(editor.state.doc.resolve(pos).pos)
      return { left: 180, right: 180, top: 160 }
    },
  }
  const stop = observeSelectionToolbar(editorView, toolbar, [])
  assert.deepEqual(measured, [10, 30])
  loadAnnotatedMarkdown(editor, { text: 'Hi' })
  assert.equal(editor.state.selection.empty, true)
  viewport.dispatchEvent(new Event('resize'))
  assert.equal(toolbar.style.visibility, 'hidden')
  assert.deepEqual(measured, [10, 30])
  stop()
  editor.destroy()
})
