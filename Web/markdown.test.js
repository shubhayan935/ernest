import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '@tiptap/core'
import Image from '@tiptap/extension-image'
import { DOMSerializer } from '@tiptap/pm/model'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { markdownExtensions } from './markdown.js'
import { HighlightedCodeBlock } from './codeBlock.js'
import { annotationExtensions, canAnchorComment, commentAtCaret, commentDraftAnchor, loadAnnotatedMarkdown } from './annotations.js'
import { mapCommentRange, snapshot } from './model.js'

test('the editor preserves longer fences when saving code containing backticks', () => {
  const markdown = '````text\n  one\n```\n  two\n````'
  const editor = new Editor({
    element: null,
    extensions: markdownExtensions,
    content: markdown,
    contentType: 'markdown',
  })
  assert.equal(editor.getJSON().content[0].content[0].text, '  one\n```\n  two')
  assert.equal(editor.getMarkdown().trimEnd(), markdown)
  editor.destroy()
})

test('the editor clipboard serializer preserves link and image titles', () => {
  const editor = new Editor({
    element: null,
    extensions: [...markdownExtensions, Image],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
  })
  const schema = editor.schema
  const serializer = DOMSerializer.fromSchema(schema)
  const link = schema.marks.link.create({ href: 'https://example.com', title: 'Link title' })
  const image = schema.nodes.image.create({ src: 'https://example.com/image.png', title: 'Image title' })
  assert.equal(serializer.marks.link(link, true)[1].title, 'Link title')
  assert.equal(serializer.nodes.image(image)[1].title, 'Image title')
  editor.destroy()
})

test('comment drafts cannot post when their mapped text becomes a code block', () => {
  const editor = new Editor({
    element: null,
    extensions: [...markdownExtensions, ...annotationExtensions],
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Alpha beta' }] }] },
  })
  const range = { from: 1, to: 6 }
  assert.equal(canAnchorComment(editor, range), true)
  const transaction = editor.state.tr.setBlockType(range.from, range.to, editor.schema.nodes.codeBlock)
  const mapped = mapCommentRange(range, [transaction])
  editor.view.dispatch(transaction)
  assert.deepEqual(mapped, range)
  assert.equal(canAnchorComment(editor, mapped), false)
  editor.destroy()
})

test('comment draft anchoring follows the draft range instead of the editor caret', () => {
  const editor = new Editor({
    element: null,
    extensions: [...markdownExtensions, ...annotationExtensions],
    content: { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Alpha beta' }] },
      { type: 'codeBlock', content: [{ type: 'text', text: 'Gamma delta' }] },
    ] },
  })
  const paragraph = { from: 1, to: 6 }
  const code = { from: 13, to: 18 }
  editor.commands.setTextSelection(code.from)
  assert.equal(canAnchorComment(editor, paragraph), true)
  editor.commands.setTextSelection(paragraph.from)
  assert.equal(canAnchorComment(editor, code), false)
  editor.destroy()
})

test('comments require text in the selection, not just an inline equation', () => {
  const editor = new Editor({
    element: null,
    extensions: [...markdownExtensions, ...annotationExtensions],
    content: { type: 'doc', content: [{ type: 'paragraph', content: [
      { type: 'inlineMath', attrs: { latex: 'x' } },
      { type: 'text', text: ' words' },
    ] }] },
  })
  assert.equal(canAnchorComment(editor, { from: 1, to: 2 }), false)
  assert.equal(canAnchorComment(editor, { from: 1, to: 8 }), true)
  assert.equal(commentDraftAnchor(editor, { from: 1, to: 8 }), 2)
  assert.equal(commentDraftAnchor(editor, { from: 3, to: 8 }), 3)
  editor.destroy()
})

test('only the comment containing the text caret gets shadow decorations', () => {
  const editor = new Editor({
    element: null,
    extensions: [...markdownExtensions, ...annotationExtensions],
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Alpha beta gamma' }] }] },
  })
  const plugin = editor.extensionManager.plugins.find(plugin => plugin.key.startsWith('commentCaret$'))
  let state = editor.state.reconfigure({ plugins: [plugin] })
  const { bold, comment } = state.schema.marks
  state = state.apply(state.tr
    .addMark(1, 6, comment.create({ thread: 'alpha' }))
    .addMark(3, 6, bold.create())
    .addMark(12, 17, comment.create({ thread: 'gamma' })))

  const shadowRanges = (from, to) => {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)))
    return plugin.props.decorations(state).find().map(({ from, to }) => [from, to])
  }
  assert.deepEqual(shadowRanges(3), [[1, 3], [3, 6]])
  assert.equal(commentAtCaret(state)?.attrs.thread, 'alpha')
  assert.deepEqual(shadowRanges(14), [[12, 17]])
  assert.equal(commentAtCaret(state)?.attrs.thread, 'gamma')
  assert.deepEqual(shadowRanges(9), [])
  assert.deepEqual(shadowRanges(6), [])
  assert.deepEqual(shadowRanges(12), [])
  assert.deepEqual(shadowRanges(2, 4), [])
  assert.equal(commentAtCaret(state), undefined)
  assert.deepEqual(shadowRanges(2), [[1, 3], [3, 6]])
  state = state.apply(state.tr.insertText('x'))
  assert.deepEqual(plugin.props.decorations(state).find().map(({ from, to }) => [from, to]), [[1, 4], [4, 7]])
  editor.destroy()
})

test('highlight and comment cover exactly the selected text after saving and reopening', () => {
  const text = "I started walking in the mornings because I couldn't think anywhere else. The streets were empty and the light was soft."
  const target = 'streets were empty'
  const range = { from: 79, to: 97 }
  const comments = [{ id: 'walk-note', text: 'A detail worth keeping.' }]
  const attrs = { comment: { thread: 'walk-note' }, highlight: { color: 'var(--tint-3)' } }
  const marks = Object.entries(attrs).map(([type, attrs]) => ({ ...range, type, attrs }))
  const createEditor = () => new Editor({
    element: null,
    extensions: [...markdownExtensions, ...annotationExtensions],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
  })
  const assertAnchors = editor => {
    for (const [type, attributes] of Object.entries(attrs)) {
      let markedText = ''
      editor.state.doc.descendants(node => {
        if (node.isText && node.marks.some(mark => mark.type.name === type)) {
          assert.deepEqual({ ...node.marks.find(mark => mark.type.name === type).attrs }, attributes)
          markedText += node.text
        }
      })
      assert.equal(markedText, target, type)
    }
  }

  const editor = createEditor()
  loadAnnotatedMarkdown(editor, { text, marks })
  assertAnchors(editor)

  loadAnnotatedMarkdown(editor, { text })
  editor.chain().setTextSelection(range).setMark('comment', attrs.comment).toggleHighlight(attrs.highlight).run()
  assertAnchors(editor)
  const saved = snapshot(editor, comments, {})
  assert.deepEqual(saved.marks.map(mark => ({ ...mark, attrs: { ...mark.attrs } })).sort((a, b) => a.type.localeCompare(b.type)), marks)
  const { text: markdown, ...sidecar } = saved
  editor.destroy()

  const reopened = createEditor()
  loadAnnotatedMarkdown(reopened, { text: markdown, ...JSON.parse(JSON.stringify(sidecar)) })
  assertAnchors(reopened)
  reopened.destroy()
})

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

test('code blocks auto-detect syntax and save language overrides in Markdown', () => {
  const editor = new Editor({ element: null, extensions: markdownExtensions, content: { type: 'doc', content: [{ type: 'paragraph' }] } })
  const code = 'def greet(name):\n    return f"Hello, {name}!"'
  const markdown = 'Intro\n\n```\n' + code + '\n```'
  editor.commands.setContent(markdown, { contentType: 'markdown' })
  const pos = editor.state.doc.firstChild.nodeSize
  const plugin = editor.extensionManager.plugins.find(plugin => plugin.spec.key?.key.startsWith('lowlight$'))
  let state = EditorState.create({ doc: editor.state.doc, plugins: [plugin] })
  const tokens = () => plugin.getState(state).find().map(({ from, to }) => state.doc.textBetween(from, to))
  const chooseLanguage = language => {
    state = state.apply(state.tr.setNodeMarkup(pos, undefined, { language }))
    return editor.markdown.serialize(state.doc.toJSON()).trim()
  }

  assert.equal(state.doc.lastChild.attrs.language, null)
  assert.ok(tokens().includes('def'))
  const saved = chooseLanguage('plaintext')
  assert.equal(saved, markdown.replace('```\n', '```plaintext\n'))
  assert.deepEqual(tokens(), [])
  editor.commands.setContent(saved, { contentType: 'markdown' })
  assert.equal(editor.state.doc.lastChild.attrs.language, 'plaintext')
  assert.equal(editor.state.doc.lastChild.textContent, code)
  assert.equal(chooseLanguage(null), markdown)
  assert.ok(tokens().includes('def'))
  editor.destroy()
})

test('auto-detection distinguishes short JavaScript snippets from INI', () => {
  const { highlightAuto } = HighlightedCodeBlock.options.lowlight
  const javascript = 'const names = ["Ada", "Grace"];\nnames.forEach(name => console.log(`Hello, ${name}!`));'
  assert.equal(highlightAuto(javascript).data.language, 'javascript')
  assert.equal(highlightAuto('[settings]\nname=Ernest\nversion=1').data.language, 'ini')
  assert.equal(highlightAuto('theme=dark\nfont=mono').data.language, 'ini')
})

test('links to Ernest pages keep their ernest:// address', () => {
  const editor = new Editor({ extensions: markdownExtensions, content: '[Notes](ernest://page/Launch%20plan/Notes.md)', contentType: 'markdown' })
  const link = editor.state.schema.marks.link
  assert.equal(link.spec.toDOM(link.create({ href: 'ernest://page/Launch%20plan/Notes.md' }))[1].href, 'ernest://page/Launch%20plan/Notes.md')
  assert.equal(editor.getJSON().content[0].content[0].marks[0].attrs.href, 'ernest://page/Launch%20plan/Notes.md')
  editor.destroy()
})
