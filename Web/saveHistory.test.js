import assert from 'node:assert/strict'
import test from 'node:test'
import { Schema } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import { isTypingChange, recordEdit, takeEditTiming } from './saveHistory.js'

test('undo grouping compares the first edit of a batch to the last actual edit', () => {
  const session = {}
  recordEdit(session, 1000)
  const first = takeEditTiming(session)
  assert.deepEqual(first, { last: 1000, startsGroup: true })
  session.editAt = first.last

  recordEdit(session, 1800)
  recordEdit(session, 2000)
  const second = takeEditTiming(session)
  assert.deepEqual(second, { last: 2000, startsGroup: true })
  session.editAt = second.last

  recordEdit(session, 2500)
  assert.deepEqual(takeEditTiming(session), { last: 2500, startsGroup: false })
  assert.equal(takeEditTiming(session), null)
})

test('formatting and block reorders stand apart from grouped text edits', () => {
  const schema = new Schema({
    nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*' }, text: {} },
    marks: { bold: {} },
  })
  const a = schema.node('paragraph', null, schema.text('First'))
  const b = schema.node('paragraph', null, schema.text('Second'))
  const doc = schema.node('doc', null, [a, b])
  const state = EditorState.create({ doc })
  assert.ok(isTypingChange(state.tr.insertText('X', 2)))
  assert.ok(isTypingChange(state.tr.delete(1, 2)))
  assert.ok(!isTypingChange(state.tr.insertText('X', 2).setMeta('uiEvent', 'paste')))
  assert.ok(!isTypingChange(state.tr.addMark(1, 6, schema.mark('bold'))))
  assert.ok(!isTypingChange(state.tr.replaceWith(0, doc.content.size, [b, a])))
})
