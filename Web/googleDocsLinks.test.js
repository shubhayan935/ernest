import assert from 'node:assert/strict'
import test from 'node:test'
import { isGoogleDocLink, pageLink } from './googleDocsLinks.js'

test('only Google Docs document links offer an import', () => {
  assert.ok(isGoogleDocLink(' https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUv/edit?tab=t.0 '))
  assert.ok(isGoogleDocLink('https://docs.google.com/document/u/1/d/1AbCdEfGhIjKlMnOpQrStUv/view'))
  assert.ok(!isGoogleDocLink('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUv/edit'))
  assert.ok(!isGoogleDocLink('https://example.com/document/d/1AbCdEfGhIjKlMnOpQrStUv'))
  assert.ok(!isGoogleDocLink('notes about docs.google.com'))
})

test('imported pages are linked by their encoded path', () => {
  assert.equal(pageLink('Launch plan/Research notes.md'), 'ernest://page/Launch%20plan/Research%20notes.md')
})
