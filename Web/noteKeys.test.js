import test from 'node:test'
import assert from 'node:assert/strict'
import { noteKey, singleLineNote } from './noteKeys.js'

function press(overrides = {}, options) {
  let commits = 0
  const event = {
    key: 'Enter',
    preventDefault() { this.defaultPrevented = true },
    ...overrides,
  }
  noteKey(event, () => commits++, options)
  return [!!event.defaultPrevented, commits]
}

test('Enter submits notes and Shift+Enter inserts a newline', () => {
  assert.deepEqual(press(), [true, 1])
  assert.deepEqual(press({ shiftKey: true }), [false, 0])
  assert.deepEqual(press({ metaKey: true, shiftKey: true }), [true, 1])
})

test('Enter leaves IME confirmation alone, including WebKit key code 229', () => {
  for (const overrides of [
    { isComposing: true },
    { nativeEvent: { isComposing: true } },
    { keyCode: 229, nativeEvent: { isComposing: false } },
    { nativeEvent: { isComposing: false, keyCode: 229 } },
  ]) assert.deepEqual(press(overrides), [false, 0])
})

test('Enter and Shift+Enter both submit single-line notes without interrupting IME', () => {
  const options = { singleLine: true }
  assert.deepEqual(press({}, options), [true, 1])
  assert.deepEqual(press({ shiftKey: true }, options), [true, 1])
  assert.deepEqual(press({ shiftKey: true, nativeEvent: { isComposing: false, keyCode: 229 } }, options), [false, 0])
})

test('single-line notes replace pasted line breaks with spaces', () => {
  assert.equal(singleLineNote('first\r\nsecond\nthird\rfourth\u2028fifth\u2029last'), 'first second third fourth fifth last')
})
