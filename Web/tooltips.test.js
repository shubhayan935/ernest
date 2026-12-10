import test from 'node:test'
import assert from 'node:assert/strict'
import { showHoverTooltips } from './tooltips.js'

test('right-click hides visible and pending tooltips and a menu prevents new ones', () => {
  let pending, menuOpen = false
  const timers = {
    setTimeout(callback) { pending = callback },
    clearTimeout() { pending = undefined },
  }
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
  const cleanup = showHoverTooltips(root, tooltip, timers)
  const hover = name => listeners.get('pointerover')({
    target: { closest: () => ({
      dataset: { tooltip: name },
      getBoundingClientRect: () => ({ left: 20, width: 100, top: 10, bottom: 30 }),
    }) },
  })
  hover('Page')
  pending()
  assert.equal(tooltip.hidden, false)
  listeners.get('pointerdown')()
  assert.equal(tooltip.hidden, true)
  hover('Tab')
  assert.ok(pending)
  listeners.get('contextmenu')()
  assert.equal(pending, undefined)
  menuOpen = true
  hover('Comments')
  assert.equal(pending, undefined)
  menuOpen = false
  hover('Offline')
  pending()
  assert.equal(tooltip.hidden, false)
  assert.equal(tooltip.textContent, 'Offline')
  cleanup()
})
