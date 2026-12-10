import { Mark, Node, markInputRule, mergeAttributes } from '@tiptap/core'
import DragHandle from '@tiptap/extension-drag-handle'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import TaskItem from '@tiptap/extension-task-item'
import TaskList from '@tiptap/extension-task-list'
import { TextStyle, Color } from '@tiptap/extension-text-style'
import { Markdown } from '@tiptap/markdown'
import { ReactNodeViewRenderer } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { CanvasView } from './Canvas'

const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes() { return { thread: { default: null, parseHTML: el => el.dataset.thread, renderHTML: a => ({ 'data-thread': a.thread }) } } },
  parseHTML() { return [{ tag: 'span[data-thread]' }] },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: 'comment-mark' }), 0] },
  renderMarkdown: (node, h) => h.renderChildren(node),
})

const ErnestHighlight = Highlight.extend({
  addInputRules() {
    return [markInputRule({ find: /(?:^|\s)(==(?!\s)([^=]+?)==)$/, type: this.type })]
  },
  renderMarkdown: (node, h) => h.renderChildren(node),
})

const ErnestTextStyle = TextStyle.extend({ renderMarkdown: (node, h) => h.renderChildren(node) })

const Canvas = Node.create({
  name: 'canvas',
  group: 'block',
  atom: true,
  addStorage: () => ({ data: {}, refresh: new Map() }),
  addAttributes() { return { id: { default: null } } },
  parseHTML() { return [{ tag: 'div[data-canvas]', getAttrs: el => ({ id: el.dataset.canvas }) }] },
  renderHTML({ node }) { return ['div', { 'data-canvas': node.attrs.id }] },
  renderMarkdown: node => '<!-- ernest:canvas ' + node.attrs.id + ' -->',
  markdownTokenizer: {
    name: 'canvas',
    level: 'block',
    start: '<!-- ernest:canvas',
    tokenize(source) {
      const match = /^<!-- ernest:canvas ([0-9a-f-]+) -->\s*/i.exec(source)
      return match ? { type: 'canvas', raw: match[0], id: match[1] } : undefined
    },
  },
  parseMarkdown: (token, h) => h.createNode('canvas', { id: token.id }),
  addNodeView() { return ReactNodeViewRenderer(CanvasView) },
})

const Callout = Node.create({
  name: 'callout', group: 'block', content: 'block+', defining: true,
  parseHTML: () => [{ tag: 'aside[data-callout]' }],
  renderHTML: () => ['aside', { 'data-callout': '' }, 0],
  renderMarkdown: (node, h) => '> [!NOTE]\n' + node.content.map(child => h.renderChildren([child]).split('\n').map(line => '> ' + line).join('\n')).join('\n> \n'),
  markdownTokenizer: {
    name: 'callout', level: 'block', start: '> [!NOTE]',
    tokenize(source, _tokens, lexer) {
      const m = /^> \[!NOTE\]\n((?:>[^\n]*(?:\n|$))*)/.exec(source)
      if (!m) return
      return { type: 'callout', raw: m[0], tokens: lexer.blockTokens(m[1].replace(/^> ?/gm, '')) }
    },
  },
  parseMarkdown: (token, h) => h.createNode('callout', {}, h.parseChildren(token.tokens)),
})

export const extensions = [
  StarterKit.configure({ undoRedo: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false } }),
  Markdown, ErnestHighlight.configure({ multicolor: true }), ErnestTextStyle, Color,
  Image.configure({ allowBase64: true }), TaskList, TaskItem.configure({ nested: true }), Comment, Canvas, Callout,
  DragHandle.configure({ render() {
    const grip = document.createElement('div')
    grip.className = 'block-grip'
    grip.textContent = '⠿'
    grip.setAttribute('aria-label', 'Drag block')
    return grip
  } }),
]

export function loadSnapshot(editor, value) {
  editor.storage.canvas.data = value.canvases ?? {}
  editor.commands.setContent(value.text || '', { contentType: 'markdown', emitUpdate: false })
  const tr = editor.state.tr
  for (const { type, from, to, attrs } of value.marks ?? []) {
    if (editor.schema.marks[type] && from >= 0 && to <= tr.doc.content.size && from < to) {
      tr.addMark(from, to, editor.schema.marks[type].create(attrs))
    }
  }
  editor.view.dispatch(tr.setMeta('ernestLoad', true))
  for (const refresh of editor.storage.canvas.refresh.values()) refresh()
}
