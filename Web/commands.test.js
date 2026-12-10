import test from 'node:test'
import assert from 'node:assert/strict'
import { getSchema } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { searchCommand } from './commands.js'
import { markdownExtensions } from './markdown.js'

const doc = getSchema(markdownExtensions).nodeFromJSON({
  type: 'doc',
  content: [{ type: 'horizontalRule' }, { type: 'paragraph', content: [{ type: 'text', text: 'Words' }] }],
})

test('the search shortcut toggles the search bar and still links text selections', () => {
  const selectedText = TextSelection.create(doc, 2, 7)
  assert.equal(searchCommand('', null), 'open')
  assert.equal(searchCommand('search', null), 'close')
  assert.equal(searchCommand('search', selectedText), 'close')
  assert.equal(searchCommand('', selectedText), 'link')
})

test('the search shortcut opens search for a selected divider or an editor caret', () => {
  assert.equal(searchCommand('', NodeSelection.create(doc, 0)), 'open')
  assert.equal(searchCommand('', TextSelection.create(doc, 2)), 'open')
})
