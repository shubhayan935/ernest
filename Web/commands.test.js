import test from 'node:test'
import assert from 'node:assert/strict'
import { searchCommand } from './commands.js'

test('the search shortcut toggles the search bar and still links editor selections', () => {
  assert.equal(searchCommand('', false), 'open')
  assert.equal(searchCommand('search', false), 'close')
  assert.equal(searchCommand('search', true), 'close')
  assert.equal(searchCommand('', true), 'link')
})
