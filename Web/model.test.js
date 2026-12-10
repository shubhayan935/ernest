import test from 'node:test'
import assert from 'node:assert/strict'
import { Mapping, StepMap } from '@tiptap/pm/transform'
import { canvasConnectionDrop, deleteCanvasSelection, isPageOrChild, layoutCanvas, mapCommentRange, menuPosition, parentOf, removePageFromTrail, reorderTabs, splitSearch } from './model.js'

test('bracket hints are separate from search words', () => {
  assert.deepEqual(splitSearch('[discussion] apple'), { query: 'apple', hint: 'discussion' })
  assert.deepEqual(splitSearch('a [half'), { query: 'a [half', hint: '' })
})

test('a nested document points to its parent page', () => {
  assert.equal(parentOf('Drafts/Essays/Walking.md'), 'Drafts/Essays.md')
  assert.equal(parentOf('Drafts.md'), '')
})

test('deleting a page affects its own tabs and descendants, not similar names', () => {
  const tabs = ['Draft.md', 'Draft/Part.md', 'Draft/Part/Notes.md', 'Drafts.md', 'Drafts/Part.md']
  assert.deepEqual(tabs.filter(id => isPageOrChild(id, 'Draft.md')), tabs.slice(0, 3))
})

test('deleting a page keeps the exact visit or falls back to a surviving neighbor', () => {
  const trail = ['A.md', 'B.md', 'A.md', 'B/Child.md', 'C.md']
  assert.deepEqual(removePageFromTrail(trail, 0, 'B.md'), { trail: ['A.md', 'A.md', 'C.md'], index: 0 })
  assert.deepEqual(removePageFromTrail(trail, 2, 'B.md'), { trail: ['A.md', 'A.md', 'C.md'], index: 1 })
  assert.deepEqual(removePageFromTrail(trail, 2, 'A.md'), { trail: ['B.md', 'B/Child.md', 'C.md'], index: 0 })
  assert.deepEqual(removePageFromTrail(trail, 0, 'A.md'), { trail: ['B.md', 'B/Child.md', 'C.md'], index: 0 })
  assert.deepEqual(removePageFromTrail(['A.md'], 0, 'A.md'), { trail: [], index: -1 })
})

test('context menus open at the click and flip away from window edges', () => {
  assert.deepEqual(menuPosition({ x: 50, y: 80 }, 170, 220, 560, 430), { left: 50, top: 80, origin: '0px 0px' })
  assert.deepEqual(menuPosition({ x: 540, y: 400 }, 170, 220, 560, 430), { left: 370, top: 180, origin: '170px 220px' })
  assert.deepEqual(menuPosition({ x: 1, y: 2 }, 170, 220, 560, 430), { left: 8, top: 8, origin: '0px 0px' })
})

test('draft anchors follow text edits without absorbing boundary insertions or replacements', () => {
  const map = (...steps) => ({ mapping: new Mapping(steps.map(step => new StepMap(step))) })
  const anchor = { from: 3, to: 8 }
  assert.deepEqual(mapCommentRange(anchor, [map([1, 0, 2]), map([5, 0, 1], [11, 0, 2])]), { from: 6, to: 11 })
  assert.equal(mapCommentRange(anchor, [map([3, 5, 2])]), null)
})

test('tabs move only once the drag crosses the target midpoint in its direction', () => {
  const tabs = ['a', 'b', 'c']
  assert.equal(reorderTabs(tabs, 'a', 'b', false), tabs)
  assert.deepEqual(reorderTabs(tabs, 'a', 'b', true), ['b', 'a', 'c'])
  assert.equal(reorderTabs(tabs, 'c', 'a', true), tabs)
  assert.deepEqual(reorderTabs(tabs, 'c', 'a', false), ['c', 'a', 'b'])
  assert.equal(reorderTabs(tabs, 'x', 'b', true), tabs)
})

test('canvas deletion removes selected boxes and their connections together', () => {
  const nodes = [{ id: 'a', selected: true }, { id: 'b' }, { id: 'c' }]
  const edges = [{ source: 'a', target: 'b' }, { source: 'b', target: 'c', selected: true }, { source: 'c', target: 'b' }]
  assert.deepEqual(deleteCanvasSelection(nodes, edges), { nodes: nodes.slice(1), edges: edges.slice(2) })
})

test('a source arrow released on empty canvas retains its handle and release coordinates', () => {
  const pane = { ownerDocument: { elementFromPoint: (x, y) => x === 17 && y === 24 ? pane : null } }
  const pointer = { clientX: 17, clientY: 24 }
  const state = { isValid: null, fromHandle: { type: 'source', nodeId: 'a', id: 'out' } }
  const drop = { point: { x: 17, y: 24 }, connection: { source: 'a', sourceHandle: 'out' } }
  assert.deepEqual(canvasConnectionDrop({ type: 'mouseup', ...pointer }, state, pane), drop)
  assert.deepEqual(canvasConnectionDrop({ type: 'touchend', changedTouches: [pointer] }, state, pane), drop)
})

test('canvas does not create a box on a completed, canceled or non-pane drop', () => {
  const pane = { ownerDocument: { elementFromPoint: x => x === 1 ? pane : x === 2 ? {} : null } }
  const event = { type: 'mouseup', clientX: 1, clientY: 2 }
  const state = { isValid: false, fromHandle: { type: 'source', nodeId: 'a' } }
  assert.equal(canvasConnectionDrop(event, { ...state, isValid: true }, pane), undefined)
  assert.equal(canvasConnectionDrop(event, { ...state, fromHandle: { type: 'target' } }, pane), undefined)
  assert.equal(canvasConnectionDrop(event, { ...state, fromHandle: null }, pane), undefined)
  assert.equal(canvasConnectionDrop({ ...event, type: 'mousemove' }, state, pane), undefined)
  assert.equal(canvasConnectionDrop({ type: 'touchend', changedTouches: [] }, state, pane), undefined)
  assert.equal(canvasConnectionDrop({ ...event, clientX: 2 }, state, pane), undefined)
  assert.equal(canvasConnectionDrop({ ...event, clientX: 3 }, state, pane), undefined)
  assert.equal(canvasConnectionDrop(event, state, null), undefined)
})

test('diagram layout keeps boxes distinct and connected children to the right', () => {
  const nodes = [{ id: 'a', width: 280 }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  const arranged = layoutCanvas(nodes, [{ source: 'a', target: 'b' }, { source: 'a', target: 'c' }])
  const [a, b, c, d] = nodes.map(node => arranged.find(item => item.id === node.id).position)
  assert.ok(b.x > a.x + 280)
  assert.equal(b.x, c.x)
  assert.ok(c.y > b.y)
  assert.ok(d.y > a.y)
})
