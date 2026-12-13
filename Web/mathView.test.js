import test from 'node:test'
import assert from 'node:assert/strict'
import { mathView } from './mathView.js'

test('both math source editors fit wrapped content when opened, edited, or resized', t => {
  const element = tag => ({
    tag,
    style: {},
    classList: { add() {}, remove() {} },
    setAttribute() {},
    append(...children) { this.children = children },
    addEventListener(event, listener) { this[event] = listener },
    focus() {},
    get scrollHeight() {
      assert.equal(this.style.height, 'auto')
      return this.contentHeight
    },
  })
  let resize, observed
  Object.defineProperties(globalThis, {
    document: { configurable: true, value: { createElement: element } },
    ResizeObserver: { configurable: true, value: class {
      constructor(callback) { resize = width => callback([{ contentRect: { width } }]) }
      observe(source) { observed = source }
      disconnect() { observed = null }
    } },
  })
  t.after(() => {
    delete globalThis.document
    delete globalThis.ResizeObserver
  })

  for (const isBlock of [true, false]) {
    const selections = []
    let pos = 8
    const view = mathView({
      node: { isBlock, attrs: { latex: '' } },
      editor: { isEditable: true, commands: { setNodeSelection: pos => selections.push(pos) } },
      getPos: () => pos,
    })
    const [formula, source] = view.dom.children
    assert.equal(source.tag, 'textarea')
    source.contentHeight = 22
    formula.click()
    assert.deepEqual(selections, isBlock ? [8] : [])
    pos = undefined
    assert.equal(source.style.height, '22px')
    assert.equal(observed, source)
    source.value = 'x'.repeat(180)
    source.contentHeight = 66
    source.input()
    assert.equal(source.style.height, '66px')
    source.contentHeight = 88
    resize(100)
    assert.equal(source.style.height, '88px')
    source.contentHeight = 44
    resize(200)
    assert.equal(source.style.height, '44px')
    view.destroy()
    assert.equal(observed, null)
  }
})
