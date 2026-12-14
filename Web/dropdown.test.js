import test from 'node:test'
import assert from 'node:assert/strict'
import { dropdownIndex, dropdownPosition } from './dropdown.js'

const options = [['', 'Auto-detect'], ['c', 'C'], ['cpp', 'C++'], ['javascript', 'JavaScript'], ['json', 'JSON']]

test('dropdown arrow and edge keys keep the active option in bounds', () => {
  assert.equal(dropdownIndex(options, 1, 'ArrowDown'), 2)
  assert.equal(dropdownIndex(options, 1, 'ArrowUp'), 0)
  assert.equal(dropdownIndex(options, 0, 'ArrowUp'), 0)
  assert.equal(dropdownIndex(options, 4, 'ArrowDown'), 4)
  assert.equal(dropdownIndex(options, 2, 'Home'), 0)
  assert.equal(dropdownIndex(options, 2, 'End'), 4)
})

test('dropdown typeahead cycles matching labels and honors multi-letter prefixes', () => {
  assert.equal(dropdownIndex(options, 1, 'c'), 2)
  assert.equal(dropdownIndex(options, 2, 'c'), 1)
  assert.equal(dropdownIndex(options, 3, 's', 'js'), 4)
  assert.equal(dropdownIndex(options, 2, 'z'), 2)
})

test('dropdown aligns with its trigger and stays within the viewport', () => {
  assert.deepEqual(dropdownPosition({ right: 200, top: 30, bottom: 54 }, 120, 90, 300, 200),
    { left: 80, top: 58, maxHeight: 90 })
  assert.deepEqual(dropdownPosition({ right: 80, top: 160, bottom: 184 }, 120, 260, 300, 200),
    { left: 8, top: 8, maxHeight: 148 })
  assert.deepEqual(dropdownPosition({ left: 95, right: 165, top: 30, bottom: 54 }, 120, 90, 200, 200, 'start'),
    { left: 72, top: 58, maxHeight: 90 })
})
