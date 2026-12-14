import test from 'node:test'
import assert from 'node:assert/strict'
import { commentLaneBounds, placeCommentCards } from './commentLayout.js'

test('comment lane fits beside the text when possible and overlays at narrow widths', () => {
  assert.deepEqual(commentLaneBounds(320), { width: 218, right: 90 })
  assert.deepEqual(commentLaneBounds(200), { width: 172, right: 16 })
  assert.deepEqual(commentLaneBounds(50), { width: 156, right: 16 })
})

test('comments appear beside their anchors in visual order without overlapping', () => {
  assert.deepEqual(placeCommentCards([
    { card: 'late', anchor: 500, height: 85 },
    { card: 'close', anchor: 160, height: 40 },
    { card: 'early', anchor: 150, height: 60 },
    { card: 'draft', anchor: 300, height: 60 },
  ], 620), [
    { card: 'early', top: 150 },
    { card: 'close', top: 222 },
    { card: 'draft', top: 300 },
    { card: 'late', top: 500 },
  ])
})

test('threads whose anchor was removed remain available after the document', () => {
  assert.deepEqual(placeCommentCards([
    { card: 'unanchored', height: 85 },
    { card: 'anchored', anchor: 490, height: 40 },
  ], 500), [
    { card: 'anchored', top: 490 },
    { card: 'unanchored', top: 542 },
  ])
})
