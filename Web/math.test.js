import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '@tiptap/core'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { loadAnnotatedMarkdown } from './annotations.js'
import { markdownExtensions } from './markdown.js'
import { snapshot } from './model.js'
import { blocks, vectors } from './commands.js'

function makeEditor(content = [{ type: 'paragraph' }]) {
  return new Editor({ element: null, extensions: markdownExtensions, content: { type: 'doc', content } })
}

test('page snapshots save and reopen both kinds of equations with exact LaTeX source', () => {
  const latex = String.raw`\begin{aligned}
y &= \frac{x_1}{2} \\
z &= y + 1
\end{aligned}`
  const inline = String.raw`\beta + \$5`
  const text = 'An inline $' + inline + '$ equation.\n\n$$\n' + latex + '\n$$\n\nAfter.'
  const editor = makeEditor()
  const reopened = makeEditor()
  loadAnnotatedMarkdown(editor, { text })
  const original = editor.getJSON()
  assert.equal(original.content[0].content[1].type, 'inlineMath')
  assert.equal(original.content[0].content[1].attrs.latex, inline)
  assert.equal(original.content[1].type, 'mathBlock')
  assert.equal(original.content[1].attrs.latex, latex)
  const saved = snapshot(editor, [], {})
  assert.equal(saved.text, text)
  loadAnnotatedMarkdown(reopened, saved)
  assert.deepEqual(reopened.getJSON(), original)
  editor.destroy()
  reopened.destroy()
})

test('currency, escaped dollars, double dollars in prose, and code do not become equations', () => {
  const editor = makeEditor()
  const text = 'It costs $5 and $10. ' + String.raw`\$x\$` + ' or $$not inline$$ or $ x $ or `$x$`.\n\n```\n$$\nx\n$$\n```'
  loadAnnotatedMarkdown(editor, { text })
  const { doc } = editor.state
  assert.ok(doc.firstChild.textContent.includes('It costs $5 and $10. $x$ or $$not inline$$ or $ x $'))
  assert.equal(doc.firstChild.childCount, 3)
  assert.equal(doc.lastChild.type.name, 'codeBlock')
  assert.equal(doc.lastChild.textContent, '$$\nx\n$$')
  editor.destroy()
})

function typeIn(editor, text, trigger, at = text.length + 1) {
  const doc = editor.schema.node('doc', null, [editor.schema.node('paragraph', null, text && editor.schema.text(text))])
  const plugins = editor.extensionManager.plugins
  const state = EditorState.create({ doc, plugins, selection: TextSelection.create(doc, at) })
  editor.view.updateState(state)
  const view = editor.view
  const handled = plugins.filter(plugin => plugin.spec.isInputRules).some(input => trigger === 'Enter'
    ? input.props.handleKeyDown(view, { key: trigger })
    : input.props.handleTextInput(view, at, at, trigger))
  return { handled, doc: editor.state.doc }
}

test('Space and Enter turn a line with only two dollars into a math block', () => {
  const editor = makeEditor()
  for (const key of [' ', 'Enter']) {
    const { handled, doc } = typeIn(editor, '$$', key)
    assert.equal(handled, true)
    assert.equal(doc.firstChild.type.name, 'mathBlock')
    assert.equal(doc.lastChild.type.name, 'paragraph')
    assert.equal(typeIn(editor, 'Text $$', key).handled, false)
    assert.equal(typeIn(editor, '$$ followed by text', key, 3).handled, false)
  }
  editor.destroy()
})

test('the inline rule replaces only the delimited source and leaves currency alone', () => {
  const editor = makeEditor()
  const { handled, doc } = typeIn(editor, String.raw`For $x_1 + \alpha`, '$')
  assert.equal(handled, true)
  assert.equal(doc.firstChild.firstChild.text, 'For ')
  assert.equal(doc.firstChild.lastChild.type.name, 'inlineMath')
  assert.equal(doc.firstChild.lastChild.attrs.latex, String.raw`x_1 + \alpha`)
  assert.equal(typeIn(editor, '$5 and ', '$').handled, false)
  assert.equal(typeIn(editor, 'The price is $5 and 10', '$', 21).handled, false)
  assert.equal(typeIn(editor, String.raw`\$x`, '$').handled, false)
  editor.destroy()
})

test('the Math entry is discoverable through the existing slash command vectors', () => {
  const index = blocks.findIndex(entry => entry[3] === 'mathBlock')
  assert.equal(blocks[index][0], 'Math')
  assert.ok(vectors(blocks)[index].includes('equation'))
})
