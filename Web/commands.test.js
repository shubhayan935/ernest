import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor, getSchema } from '@tiptap/core'
import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import { searchCommand } from './commands.js'
import { markdownExtensions } from './markdown.js'

const schema = getSchema(markdownExtensions)
const doc = schema.nodeFromJSON({
  type: 'doc',
  content: [
    { type: 'horizontalRule' },
    { type: 'paragraph', content: [{ type: 'text', text: 'Words' }] },
    { type: 'codeBlock', content: [{ type: 'text', text: 'Code' }] },
  ],
})

function searchWithSelection(overlay, selection) {
  const editor = new Editor({ element: null, extensions: markdownExtensions, content: selection.$from.doc.toJSON() })
  const { doc, tr } = editor.state
  editor.view.dispatch(tr.setSelection(Selection.fromJSON(doc, selection.toJSON())))
  const action = searchCommand(overlay, editor)
  editor.destroy()
  return action
}

test('the search shortcut toggles the search bar and still links text selections', () => {
  const selectedText = TextSelection.create(doc, 2, 7)
  assert.equal(searchCommand('', null), 'open')
  assert.equal(searchCommand('search', null), 'close')
  assert.equal(searchWithSelection('search', selectedText), 'close')
  assert.equal(searchWithSelection('', selectedText), 'link')
  assert.equal(searchWithSelection('', NodeSelection.create(doc, 1)), 'link')
})

test('the search shortcut opens search for a selected divider or an editor caret', () => {
  assert.equal(searchWithSelection('', NodeSelection.create(doc, 0)), 'open')
  assert.equal(searchWithSelection('', TextSelection.create(doc, 2)), 'open')
})

test('the search shortcut opens search for a code block that cannot take a hyperlink', () => {
  const codeBlockPos = doc.child(0).nodeSize + doc.child(1).nodeSize
  assert.equal(searchWithSelection('', NodeSelection.create(doc, codeBlockPos)), 'open')
  assert.equal(searchWithSelection('', TextSelection.create(doc, codeBlockPos + 1, codeBlockPos + 5)), 'open')
})

test('the search shortcut checks all selected table cells for text', () => {
  const firstCell = schema.node('tableCell', null, schema.node('paragraph', null, schema.text('Words')))
  const emptyCell = schema.node('tableCell', null, schema.node('paragraph'))
  const table = schema.node('table', null, schema.node('tableRow', null, [firstCell, emptyCell]))
  const tableDoc = schema.node('doc', null, table)
  const firstCellPos = 2
  const emptyCellPos = firstCellPos + firstCell.nodeSize
  assert.equal(searchWithSelection('', CellSelection.create(tableDoc, emptyCellPos)), 'open')
  assert.equal(searchWithSelection('', CellSelection.create(tableDoc, firstCellPos, emptyCellPos)), 'link')
})
