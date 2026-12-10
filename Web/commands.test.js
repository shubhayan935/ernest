import test from 'node:test'
import assert from 'node:assert/strict'
import { getSchema } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import { searchCommand } from './commands.js'
import { markdownExtensions } from './markdown.js'

const schema = getSchema(markdownExtensions)
const doc = schema.nodeFromJSON({
  type: 'doc',
  content: [{ type: 'horizontalRule' }, { type: 'paragraph', content: [{ type: 'text', text: 'Words' }] }],
})

test('the search shortcut toggles the search bar and still links text selections', () => {
  const selectedText = TextSelection.create(doc, 2, 7)
  assert.equal(searchCommand('', null), 'open')
  assert.equal(searchCommand('search', null), 'close')
  assert.equal(searchCommand('search', selectedText), 'close')
  assert.equal(searchCommand('', selectedText), 'link')
  assert.equal(searchCommand('', NodeSelection.create(doc, 1)), 'link')
})

test('the search shortcut opens search for a selected divider or an editor caret', () => {
  assert.equal(searchCommand('', NodeSelection.create(doc, 0)), 'open')
  assert.equal(searchCommand('', TextSelection.create(doc, 2)), 'open')
})

test('the search shortcut checks all selected table cells for text', () => {
  const firstCell = schema.node('tableCell', null, schema.node('paragraph', null, schema.text('Words')))
  const emptyCell = schema.node('tableCell', null, schema.node('paragraph'))
  const table = schema.node('table', null, schema.node('tableRow', null, [firstCell, emptyCell]))
  const tableDoc = schema.node('doc', null, table)
  const firstCellPos = 2
  const emptyCellPos = firstCellPos + firstCell.nodeSize
  assert.equal(searchCommand('', CellSelection.create(tableDoc, emptyCellPos)), 'open')
  assert.equal(searchCommand('', CellSelection.create(tableDoc, firstCellPos, emptyCellPos)), 'link')
})
