import test from 'node:test'
import assert from 'node:assert/strict'
import { changedAnnotations, deleteCanvasSelection, layoutCanvas, parentOf, splitSearch } from './model.js'

test('bracket hints are separate from search words', () => {
  assert.deepEqual(splitSearch('[discussion] apple'), { query: 'apple', hint: 'discussion' })
  assert.deepEqual(splitSearch('a [half'), { query: 'a [half', hint: '' })
})

test('a nested document points to the folder page', () => {
  assert.equal(parentOf('Drafts/Essays/Walking.md'), 'Drafts/Essays.md')
  assert.equal(parentOf('Drafts.md'), '')
})

test('canvas deletion removes selected boxes and their connections together', () => {
  const nodes = [{ id: 'a', selected: true }, { id: 'b' }, { id: 'c' }]
  const edges = [{ source: 'a', target: 'b' }, { source: 'b', target: 'c', selected: true }, { source: 'c', target: 'b' }]
  assert.deepEqual(deleteCanvasSelection(nodes, edges), { nodes: nodes.slice(1), edges: edges.slice(2) })
})

test('body-only saves omit stale annotations but explicit removal records the previous value', () => {
  const comments = [{ id: 'existing' }]
  const before = { text: 'Draft', marks: [], comments }
  assert.deepEqual(changedAnnotations(before, { ...before, text: 'Draft updated' }), { previousAnnotations: {} })
  assert.deepEqual(changedAnnotations(before, { ...before, comments: [] }), { comments: [], previousAnnotations: { comments } })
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
