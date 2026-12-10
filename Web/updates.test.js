import assert from 'node:assert/strict'
import test from 'node:test'
import { feedbackKey, releaseNotes, restoredTabs } from './updates.js'

test('release notes separate feedback without changing its wording', () => {
  assert.deepEqual(releaseNotes(['Faster search', 'Feedback:  Center the ×  ', 'feedback: Show sync status']), {
    feedback: ['Center the ×', 'Show sync status'],
    also: ['Faster search'],
  })
  assert.equal(feedbackKey(' Center  the ×\n'), feedbackKey('center the ×'))
})

test('restored tabs preserve order and drop stale or duplicate pages', () => {
  assert.deepEqual(restoredTabs(['b.md', 'missing.md', 'b.md', 'a.md'], [{ id: 'a.md' }, { id: 'b.md' }]), ['b.md', 'a.md'])
  assert.deepEqual(restoredTabs(null, []), [])
})
