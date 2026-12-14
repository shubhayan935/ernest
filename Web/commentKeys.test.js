import test from 'node:test'
import assert from 'node:assert/strict'
import { commentNavigationShortcut } from './commentKeys.js'

test('comment navigation uses Command–Option and leaves block movement alone', () => {
  const modifiers = { metaKey: true, altKey: true }
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'ArrowDown' }), 'nextComment')
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'ArrowUp' }), 'previousComment')
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'ArrowDown', shiftKey: true }), null)
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'ArrowDown', ctrlKey: true }), null)
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'ArrowDown', altKey: false }), null)
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'ArrowDown', metaKey: false }), null)
  assert.equal(commentNavigationShortcut({ ...modifiers, key: 'Enter' }), null)
})
