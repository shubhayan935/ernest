import test from 'node:test'
import assert from 'node:assert/strict'

test('opening a page from the native menu dispatches its exact page ID', async () => {
  globalThis.window = new EventTarget()
  try {
    await import('./bridge.js')
    const id = 'Nested/Today’s notes.md'
    let opened
    window.addEventListener('ernest-open-page', event => { opened = event.detail })
    window.ernest.openPage(id)
    assert.equal(opened, id)
  } finally {
    delete globalThis.window
  }
})
