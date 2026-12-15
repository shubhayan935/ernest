import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '@tiptap/core'
import { markdownExtensions } from './markdown.js'
import { handleEditorLinkClick, handleEditorLinkDOMClick, handleInlineMathLinkClick, linkPreviewPosition, observeEditorLinkHover } from './editorLinks.js'

function click(href, modifiers = {}, dragged = false, thread, commentPaneOpen = true, { detail = 1, redraw = false } = {}) {
  const target = { closest: selector => selector === '[data-thread]'
    ? (thread ? { dataset: { thread } } : null)
    : (selector === 'a[href]' && href !== null ? { getAttribute: () => href } : null) }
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

test('hover shows the pointed line of a wrapped link and dismisses cleanly', () => {
  const dom = new EventTarget()
  const view = new EventTarget()
  dom.ownerDocument = { defaultView: view }
  const first = { left: 80, top: 20, bottom: 40 }
  const second = { left: 20, top: 40, bottom: 60 }
  const shown = []
  const stop = observeEditorLinkHover(dom, { current: null }, link => shown.push(link))
  const anchor = {
    closest: selector => selector === 'a[href]' ? anchor : null,
    getAttribute: () => 'ernest://page/Nested%20page.md',
    getClientRects: () => [first, second],
  }
  const fire = (type, pointerType, relatedTarget) => {
    const event = new Event(type)
    Object.defineProperty(event, 'target', { value: anchor })
    dom.dispatchEvent(Object.assign(event, { pointerType, clientY: 42, relatedTarget }))
  }
  fire('pointerover', 'touch')
  assert.deepEqual(shown, [])
  fire('pointerover', 'mouse')
  fire('pointerout', 'mouse', anchor)
  assert.deepEqual(shown, [{ page: 'Nested page.md', bounds: second }])
  view.dispatchEvent(new Event('scroll'))
  assert.equal(shown.at(-1), null)
  fire('pointerover', 'mouse')
  stop()
  assert.equal(shown.at(-1), null)
  fire('pointerover', 'mouse')
  assert.equal(shown.length, 4)
})

test('positions the link preview away from the nearest vertical edge and inside the viewport', () => {
  const viewport = { innerWidth: 600, innerHeight: 400 }
  const card = { offsetWidth: 260, offsetHeight: 160 }
  assert.deepEqual(linkPreviewPosition({ left: 24, top: 60, bottom: 80 }, card, viewport), { left: 24, top: 86 })
  assert.deepEqual(linkPreviewPosition({ left: 512, top: 370, bottom: 390 }, card, viewport), { left: 332, top: 204 })
})

test('flips or moves the preview beside the anchor to avoid nearby links', () => {
  const viewport = { innerWidth: 600, innerHeight: 400 }
  const card = { offsetWidth: 260, offsetHeight: 40 }
  const anchor = { left: 100, right: 180, top: 100, bottom: 120 }
  const below = { left: 100, right: 160, top: 132, bottom: 152 }
  const above = { left: 100, right: 160, top: 68, bottom: 88 }
  assert.deepEqual(linkPreviewPosition(anchor, card, viewport, [below]), { left: 100, top: 54 })
  assert.deepEqual(linkPreviewPosition(anchor, card, viewport, [above, below]), { left: 192, top: 100 })
})

test('crossing editor text does not immediately dismiss the Docs import card', () => {
  const dom = new EventTarget()
  const view = new EventTarget()
  dom.ownerDocument = { defaultView: view }
  const bounds = { top: 20, bottom: 40 }
  const href = 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit'
  const anchor = { closest: () => anchor, getAttribute: () => href, getClientRects: () => [bounds] }
  const text = { closest: () => null }
  const card = { contains: target => target === card, hasAttribute: () => true }
  const shown = []
  const restored = []
  const stop = observeEditorLinkHover(dom, { current: card }, link => shown.push(link), anchor => restored.push(anchor))
  function fire(target, type, element, relatedTarget, key) {
    const event = new Event(type, { cancelable: true })
    Object.defineProperty(event, 'target', { value: element })
    target.dispatchEvent(Object.assign(event, { clientY: 30, relatedTarget, key }))
    return event
  }
  fire(dom, 'pointerover', anchor)
  fire(dom, 'pointerout', anchor, text)
  fire(dom, 'pointerover', text, anchor)
  fire(view, 'pointerover', card, text)
  assert.deepEqual(shown, [{ href, bounds }])
  let focused = false
  card.querySelector = () => ({ focus: () => { focused = true } })
  const tab = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Tab' })
  view.dispatchEvent(tab)
  assert.equal(focused, true)
  assert.equal(tab.defaultPrevented, true)
  assert.deepEqual(shown, [{ href, bounds }])
  const escape = fire(view, 'keydown', card, null, 'Escape')
  assert.equal(escape.defaultPrevented, true)
  assert.deepEqual(shown, [{ href, bounds }, null])
  assert.deepEqual(restored, [anchor])
  stop()
})

test('inline math linked by the editor opens its link instead of entering math editing', t => {
  const editor = new Editor({ extensions: markdownExtensions, content: '$x$', contentType: 'markdown' })
  t.after(() => editor.destroy())
  editor.commands.setTextSelection({ from: 1, to: 2 })
  editor.commands.setLink({ href: 'ernest://page/Next%20page.md' })
  const formula = editor.state.doc.firstChild.firstChild
  assert.equal(formula.type.name, 'inlineMath')
  const anchor = { getAttribute: () => formula.marks.find(mark => mark.type.name === 'link')?.attrs.href }
  const target = { closest: selector => selector === 'a[href]' ? anchor : selector === '.math-inline .math-formula' ? target : null }
  const opened = []
  for (const altKey of [false, true]) {
    const event = { target, button: 0, detail: 1, altKey,
      preventDefault() { this.defaultPrevented = true },
      stopPropagation() { this.propagationStopped = true },
    }
    handleInlineMathLinkClick(event, event => handleEditorLinkClick(event, false, id => opened.push(id)))
    assert.equal(Boolean(event.defaultPrevented), !altKey)
    assert.equal(Boolean(event.propagationStopped), !altKey)
  }
  const keyboardClick = { target, button: 0, detail: 0,
    preventDefault() { this.defaultPrevented = true },
    stopPropagation() { assert.fail('keyboard activation must reach the math button') },
  }
  const followKeyboardLink = () => assert.fail('keyboard activation must not follow the link')
  handleInlineMathLinkClick(keyboardClick, followKeyboardLink)
  assert.equal(Boolean(keyboardClick.defaultPrevented), false)
  assert.equal(handleEditorLinkDOMClick(keyboardClick, followKeyboardLink), true)
  assert.equal(keyboardClick.defaultPrevented, true)
  assert.deepEqual(opened, ['Next page.md'])
})
