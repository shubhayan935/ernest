import assert from 'node:assert/strict'
import test from 'node:test'
import { recordEdit, takeEditTiming } from './saveHistory.js'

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
