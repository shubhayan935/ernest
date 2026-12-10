import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '@tiptap/core'
import { markdownExtensions } from './markdown.js'

test('imported Markdown keeps deep headings and editable table cells after saving', () => {
  const editor = new Editor({ element: null, extensions: markdownExtensions, content: { type: 'doc', content: [{ type: 'paragraph' }] } })
  const markdown = [
    '#### Fourth', '', '##### Fifth', '', '###### Sixth', '',
    '| Name | Price |', '| :--- | ---: |',
    '| **Tea**  \\| toast | `$  4` |', '| Coffee | $5 |',
  ].join('\n')
  editor.commands.setContent(markdown, { contentType: 'markdown' })
  const original = editor.state.doc.toJSON()
  assert.deepEqual(original.content.slice(0, 3).map(node => node.attrs.level), [4, 5, 6])
  assert.equal(original.content[3].type, 'table')
  assert.equal(editor.state.doc.lastChild.textContent, 'NamePriceTea  | toast$  4Coffee$5')
  const saved = editor.getMarkdown()
  editor.commands.setContent(saved, { contentType: 'markdown' })
  assert.deepEqual(editor.state.doc.toJSON(), original)
  editor.destroy()
})

test('table headers and cells only accept one inline paragraph', () => {
  const editor = new Editor({ element: null, extensions: markdownExtensions, content: { type: 'doc', content: [{ type: 'paragraph' }] } })
  const { nodes } = editor.schema
  for (const cell of [nodes.tableHeader, nodes.tableCell]) {
    assert.ok(cell.contentMatch.matchType(nodes.paragraph)?.validEnd)
    assert.equal(cell.contentMatch.matchType(nodes.heading), null)
    assert.equal(cell.contentMatch.matchType(nodes.bulletList), null)
    assert.equal(cell.contentMatch.matchType(nodes.paragraph).matchType(nodes.paragraph), null)
  }
  editor.destroy()
})

test('a table keeps consecutive spaces in plain text and inline code', () => {
  const editor = new Editor({ element: null, extensions: markdownExtensions, content: { type: 'doc', content: [{ type: 'paragraph' }] } })
  const markdown = '| Text and code |\n| --- |\n| a  b `x  y` |'
  editor.commands.setContent(markdown, { contentType: 'markdown' })
  const original = editor.state.doc.toJSON()
  assert.deepEqual(original.content[0].content[1].content[0].content[0].content, [
    { type: 'text', text: 'a  b ' },
    { type: 'text', marks: [{ type: 'code' }], text: 'x  y' },
  ])
  const saved = editor.getMarkdown()
  assert.ok(saved.includes('| a  b `x  y` |'))
  editor.commands.setContent(saved, { contentType: 'markdown' })
  assert.deepEqual(editor.state.doc.toJSON(), original)
  editor.destroy()
})
