import assert from 'node:assert/strict'
import test from 'node:test'
import { externalizeInlineImages, imageDisplayURL, replaceInlineImages } from './imageAssets.js'
import { compactHistory } from './saveHistory.js'

test('display resolves only Ernest image assets; Markdown keeps a relative path', async () => {
  const name = 'a'.repeat(64) + '.png'
  const local = '../../.assets/' + name
  const source = 'data:IMAGE/png;base64,AA=='
  const text = `![image](${source}) ![copy](<${source}>)`
  let uploads = 0
  const map = await externalizeInlineImages(text, async value => {
    assert.equal(value, source)
    uploads++
    return local
  })
  assert.equal(uploads, 1)
  assert.equal(replaceInlineImages(text, map), `![image](${local}) ![copy](<${local}>)`)
  assert.equal(imageDisplayURL(local), 'ernest-asset://image/' + name)
  assert.equal(imageDisplayURL('public/.assets/' + name), 'public/.assets/' + name)
})

test('history keeps the most recent distinct states within the shared UTF-8 budget', () => {
  const small = { text: 'small' }
  const newest = { text: 'é'.repeat(80_000) }
  const other = { text: '😀'.repeat(30_000) }
  assert.deepEqual(compactHistory([small, newest, newest], [small, other]), { undo: [small, newest], redo: [] })
  const entries = Array.from({ length: 15 }, (_, i) => ({ text: String(i) }))
  assert.deepEqual(compactHistory(entries, []).undo, entries.slice(-12))
})

test('history only collapses adjacent duplicates within each stack', () => {
  const a = { text: 'A' }
  const b = { text: 'B' }
  assert.deepEqual(compactHistory([a, b, b, a], [a, a]), { undo: [a, b, a], redo: [a] })
})

test('code examples and malformed data images survive a save beside a valid image', async () => {
  const image = 'data:image/png;base64,AA=='
  const broken = 'data:image/png;base64,A'
  const examples = '\x60\x60![](' + image + ')\x60\x60\n\n~~~markdown\n![](' + image + ')\n~~~~\n\n![](' + broken + ')\n\n'
  const text = examples + '![](' + image + ')'
  const attempted = []
  const replacements = await externalizeInlineImages(text, source => {
    attempted.push(source)
    return source === broken ? null : '.assets/actual.png'
  })
  assert.deepEqual(attempted, [broken, image])
  assert.equal(replaceInlineImages(text, replacements), examples + '![](.assets/actual.png)')
})
