import test from 'node:test'
import assert from 'node:assert/strict'
import { observeSelectionToolbar } from './selectionToolbar.js'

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
  const editorView = { coordsAtPos: pos => ({ left: x + pos, right: x + pos, top: 160 }) }
  const stop = observeSelectionToolbar(editorView, { from: 10, to: 30 }, toolbar, layout)
  assert.deepEqual(toolbar.style, { left: '200px', top: '121px' })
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
})
