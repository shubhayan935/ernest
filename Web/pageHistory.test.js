import test from 'node:test'
import assert from 'node:assert/strict'
import { createPageHistory } from './pageHistory.js'

test('undo waits for a pending page action and redo reapplies it', async () => {
  const history = createPageHistory()
  const events = []
  const rename = history.perform(async () => {
    await Promise.resolve()
    events.push('rename')
    return {
      undo: () => events.push('restore name'),
      redo: () => events.push('rename again'),
    }
  })
  const undo = history.move(false)
  const redo = history.move(true)
  await Promise.all([rename, undo, redo])
  assert.deepEqual(events, ['rename', 'restore name', 'rename again'])
})

test('failed command remains undoable and a new action clears redo', async () => {
  const history = createPageHistory()
  let blocked = true
  await history.perform(() => ({
    undo: () => { if (blocked) throw new Error('Page exists') },
    redo: () => assert.fail('Redo should be gone'),
  }))
  await assert.rejects(history.move(false), /Page exists/)
  blocked = false
  assert.equal(await history.move(false), true)
  await history.perform(() => {})
  assert.equal(await history.move(false), false)
  await history.perform(() => ({ undo() {}, redo() {} }))
  assert.equal(await history.move(true), false)
})

test('editor can consume a shortcut before page history, or handle its fallback', async () => {
  const history = createPageHistory()
  const calls = []
  await history.perform(() => ({ undo: () => calls.push('page') }))
  const editor = () => { calls.push('editor'); return true }
  await history.move(false, editor)
  await history.move(false, undefined, editor)
  await history.move(false, undefined, editor)
  assert.deepEqual(calls, ['editor', 'page', 'editor'])
  history.clearRedo()
  assert.equal(await history.move(true), false)
})
