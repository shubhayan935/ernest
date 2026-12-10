import test from 'node:test'
import assert from 'node:assert/strict'
import { showHoverTooltips } from './tooltips.js'

test('tooltips show immediately, dismiss on right-click, and stay hidden while a menu is open', () => {
  let menuOpen = false
  const listeners = new Map()
  const view = Object.assign(new EventTarget(), { innerWidth: 800, innerHeight: 600 })
  const root = {
    ownerDocument: { defaultView: view },
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: name => listeners.delete(name),
    hasAttribute: () => menuOpen,
    contains: () => true,
  }
  const tooltip = { hidden: true, style: {}, offsetWidth: 60, offsetHeight: 20 }
  const cleanup = showHoverTooltips(root, tooltip)
  const hover = name => listeners.get('pointerover')({
    target: { closest: () => ({
      dataset: { tooltip: name },
      getBoundingClientRect: () => ({ left: 20, width: 100, top: 10, bottom: 30 }),
    }) },
  })
  hover('Page')
  assert.equal(tooltip.hidden, false)
  assert.equal(tooltip.textContent, 'Page')
  listeners.get('pointerdown')()
  assert.equal(tooltip.hidden, true)
  hover('Tab')
  assert.equal(tooltip.hidden, false)
  listeners.get('contextmenu')()
  assert.equal(tooltip.hidden, true)
  menuOpen = true
  hover('Comments')
  assert.equal(tooltip.hidden, true)
  menuOpen = false
  hover('Offline')
  assert.equal(tooltip.hidden, false)
  assert.equal(tooltip.textContent, 'Offline')
  cleanup()
})
