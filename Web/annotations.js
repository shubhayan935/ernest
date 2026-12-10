import { Mark, markInputRule, mergeAttributes } from '@tiptap/core'
import Highlight from '@tiptap/extension-highlight'
import { TextStyle, Color } from '@tiptap/extension-text-style'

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

export const annotationExtensions = [ErnestHighlight.configure({ multicolor: true }), ErnestTextStyle, Color, Comment]

export function canAnchorComment(editor, range) {
  return !!range && editor.can().chain().setTextSelection(range).setMark('comment').run()
}

export function loadAnnotatedMarkdown(editor, { text, marks = [] }) {
  editor.commands.setContent(text || '', { contentType: 'markdown', emitUpdate: false })
  const tr = editor.state.tr
  for (const { type, from, to, attrs } of marks) {
    if (editor.schema.marks[type] && from >= 0 && to <= tr.doc.content.size && from < to) {
      tr.addMark(from, to, editor.schema.marks[type].create(attrs))
    }
  }
  editor.view.dispatch(tr.setMeta('ernestLoad', true))
}
