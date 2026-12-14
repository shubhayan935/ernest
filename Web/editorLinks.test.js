import test from 'node:test'
import assert from 'node:assert/strict'
import { handleEditorLinkClick, handleEditorLinkDOMClick } from './editorLinks.js'

function click(href, modifiers = {}, dragged = false, thread, commentPaneOpen = true, { detail = 1, redraw = false } = {}) {
  const target = { closest: selector => selector === '[data-thread]'
    ? (thread ? { dataset: { thread } } : null)
    : (href === null ? null : { getAttribute: () => href }) }
  const event = { target, button: 0, detail, ...modifiers, preventDefault() { this.defaultPrevented = true } }
  const opened = []
  const followLink = event => handleEditorLinkClick(event, commentPaneOpen, id => opened.push(['page', id]), url => opened.push(['url', url]))
  const handled = detail > 0 && !dragged && followLink(event)
  handleEditorLinkDOMClick(redraw ? { ...event, target: {} } : event, followLink)
  return { opened, prevented: Boolean(event.defaultPrevented), handled }
}

test('normal and Command clicks route external links out of Ernest without browser default navigation', () => {
  for (const href of ['https://example.com', 'http://example.com', 'mailto:hello@example.com']) {
    for (const metaKey of [false, true]) {
      assert.deepEqual(click(href, { metaKey }), { opened: [['url', href]], prevented: true, handled: true })
    }
  }
})

test('clicking an Ernest page link opens the decoded page in the editor', () => {
  assert.deepEqual(click('ernest://page/Launch%20plan/Notes%25.md'), {
    opened: [['page', 'Launch plan/Notes%.md']], prevented: true, handled: true,
  })
})

test('non-pointer activation follows a link exactly once', () => {
  const href = 'https://example.com'
  assert.deepEqual(click(href, {}, false, undefined, true, { detail: 0 }), {
    opened: [['url', href]], prevented: true, handled: false,
  })
})

test('plain clicks defer to comment threads on linked text, but Command-click follows the link', () => {
  const href = 'https://example.com'
  assert.deepEqual(click(href, {}, false, 'thread-1'), { opened: [], prevented: true, handled: false })
  assert.deepEqual(click(href, { metaKey: true }, false, 'thread-1'), { opened: [['url', href]], prevented: true, handled: true })
})

test('plain clicks follow commented links when the comments pane is hidden', () => {
  assert.deepEqual(click('ernest://page/Next%20page.md', {}, false, 'thread-1', false), {
    opened: [['page', 'Next page.md']], prevented: true, handled: true,
  })
})

test('a single click follows a commented link even if the later DOM click no longer targets the link', () => {
  assert.deepEqual(click('ernest://page/Next%20page.md', {}, false, 'thread-1', false, { redraw: true }), {
    opened: [['page', 'Next page.md']], prevented: false, handled: true,
  })
})

test('drag-selection and editing modifier clicks never follow links', () => {
  const href = 'https://example.com'
  const blocked = { opened: [], prevented: true, handled: false }
  assert.deepEqual(click(href, {}, true), blocked)
  for (const modifier of ['altKey', 'shiftKey', 'ctrlKey']) {
    assert.deepEqual(click(href, { [modifier]: true }), blocked)
  }
  assert.deepEqual(click(null), { opened: [], prevented: false, handled: false })
})

test('unsupported and malformed destinations cannot navigate the WebView', () => {
  for (const href of ['file:///example.md', 'javascript:void(0)', 'ernest://page/%GG', 'ernest://page/']) {
    assert.deepEqual(click(href), { opened: [], prevented: true, handled: false })
  }
})
