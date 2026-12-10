import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'
import { markdownExtensions } from './markdown.js'
import { blockDropIndex, reorderBlock } from './blockDrag.js'

test('the candidate drop slot only changes after crossing a neighboring block midpoint', () => {
  const bounds = [{ top: 0, bottom: 30 }, { top: 38, bottom: 110 }, { top: 120, bottom: 160 }]
  assert.equal(blockDropIndex(bounds, 1, 14), 0)
  assert.equal(blockDropIndex(bounds, 1, 15), 1)
  assert.equal(blockDropIndex(bounds, 1, 139), 1)
  assert.equal(blockDropIndex(bounds, 1, 140), 2)
  assert.equal(blockDropIndex(bounds, 0, 200), 2)
  assert.equal(blockDropIndex(bounds, 2, -10), 0)
})

test('dropping moves a full top-level block and preserves its marks and nested contents', () => {
  const heading = { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Heading' }] }
  const paragraph = { type: 'paragraph', content: [{ type: 'text', text: 'Bold', marks: [{ type: 'bold' }] }] }
  const quote = { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quote' }] }] }
  const editor = new Editor({
    element: null,
    extensions: markdownExtensions,
    content: { type: 'doc', content: [heading, paragraph, quote] },
  })
  const initial = editor.state.doc
  assert.equal(reorderBlock(editor.state, 1, 1), null)
  const down = reorderBlock(editor.state, 0, 2)
  assert.deepEqual(down.doc.content.content, [initial.child(1), initial.child(2), initial.child(0)])
  assert.equal(down.selection.$from.index(0), 2)
  editor.view.dispatch(down)
  const up = reorderBlock(editor.state, 1, 0)
  assert.deepEqual(up.doc.content.content, [initial.child(2), initial.child(1), initial.child(0)])
  assert.equal(up.selection.$from.index(0), 0)
  editor.destroy()
})

test('dropping a divider selects the divider instead of the following block', () => {
  const editor = new Editor({
    element: null,
    extensions: markdownExtensions,
    content: { type: 'doc', content: [{ type: 'horizontalRule' }, { type: 'paragraph' }, { type: 'paragraph' }] },
  })
  const { doc, selection } = reorderBlock(editor.state, 0, 1)
  assert.ok(selection instanceof NodeSelection)
  assert.equal(selection.node.type.name, 'horizontalRule')
  assert.equal(doc.child(selection.$from.index(0)), doc.child(1))
  editor.destroy()
})
