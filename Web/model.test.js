import test from 'node:test'
import assert from 'node:assert/strict'
import { deleteCanvasSelection, layoutCanvas, parentOf, reorderTabs, splitSearch } from './model.js'

test('bracket hints are separate from search words', () => {
  assert.deepEqual(splitSearch('[discussion] apple'), { query: 'apple', hint: 'discussion' })
  assert.deepEqual(splitSearch('a [half'), { query: 'a [half', hint: '' })
})

test('a nested document points to its parent page', () => {
  assert.equal(parentOf('Drafts/Essays/Walking.md'), 'Drafts/Essays.md')
  assert.equal(parentOf('Drafts.md'), '')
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

test('diagram layout keeps boxes distinct and connected children to the right', () => {
  const nodes = [{ id: 'a', width: 280 }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  const arranged = layoutCanvas(nodes, [{ source: 'a', target: 'b' }, { source: 'a', target: 'c' }])
  const [a, b, c, d] = nodes.map(node => arranged.find(item => item.id === node.id).position)
  assert.ok(b.x > a.x + 280)
  assert.equal(b.x, c.x)
  assert.ok(c.y > b.y)
  assert.ok(d.y > a.y)
})
