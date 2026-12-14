import test from 'node:test'
import assert from 'node:assert/strict'
import { handleEditorLinkClick } from './editorLinks.js'

function click(href, modifiers = {}, empty = true, thread, commentPaneOpen = true) {
  const target = { closest: selector => selector === '[data-thread]'
    ? (thread ? { dataset: { thread } } : null)
    : (href === null ? null : { getAttribute: () => href }) }
  const event = { target, button: 0, ...modifiers, preventDefault() { this.defaultPrevented = true } }
  const view = { state: { selection: { empty } } }
  const opened = []
  handleEditorLinkClick(view, event, commentPaneOpen, id => opened.push(['page', id]), url => opened.push(['url', url]))
  return { opened, prevented: Boolean(event.defaultPrevented) }
}

test('normal and Command clicks route external links out of Ernest without browser default navigation', () => {
  for (const href of ['https://example.com', 'http://example.com', 'mailto:hello@example.com']) {
    for (const metaKey of [false, true]) {
      assert.deepEqual(click(href, { metaKey }), { opened: [['url', href]], prevented: true })
    }
  }
})

test('clicking an Ernest page link opens the decoded page in the editor', () => {
  assert.deepEqual(click('ernest://page/Launch%20plan/Notes%25.md'), {
    opened: [['page', 'Launch plan/Notes%.md']], prevented: true,
  })
})

test('Command-click follows a link even with an existing selection', () => {
  const href = 'https://example.com'
  assert.deepEqual(click(href, { metaKey: true }, false), { opened: [['url', href]], prevented: true })
})

test('plain clicks defer to comment threads on linked text, but Command-click follows the link', () => {
  const href = 'https://example.com'
  assert.deepEqual(click(href, {}, true, 'thread-1'), { opened: [], prevented: true })
  assert.deepEqual(click(href, { metaKey: true }, true, 'thread-1'), { opened: [['url', href]], prevented: true })
})

test('plain clicks follow commented links when the comments pane is hidden', () => {
  assert.deepEqual(click('ernest://page/Next%20page.md', {}, true, 'thread-1', false), {
    opened: [['page', 'Next page.md']], prevented: true,
  })
})

test('editor selection and editing modifier clicks never follow links', () => {
  const href = 'https://example.com'
  const blocked = { opened: [], prevented: true }
  assert.deepEqual(click(href, {}, false), blocked)
  for (const modifier of ['altKey', 'shiftKey', 'ctrlKey']) {
    assert.deepEqual(click(href, { [modifier]: true }), blocked)
  }
  assert.deepEqual(click(null), { opened: [], prevented: false })
})

test('unsupported and malformed destinations cannot navigate the WebView', () => {
  for (const href of ['file:///example.md', 'javascript:void(0)', 'ernest://page/%GG', 'ernest://page/']) {
    assert.deepEqual(click(href), { opened: [], prevented: true })
  }
})
