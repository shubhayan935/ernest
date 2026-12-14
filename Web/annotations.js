import { Mark, markInputRule, mergeAttributes } from '@tiptap/core'
import Highlight from '@tiptap/extension-highlight'
import { TextStyle, Color } from '@tiptap/extension-text-style'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export function commentAtCaret(state, type = state.schema.marks.comment) {
  const cursor = state.selection instanceof TextSelection && state.selection.$cursor
  return cursor ? type.isInSet(cursor.marks()) : undefined
}

function commentCaretDecorations(doc, comment) {
  if (!comment) return DecorationSet.empty
  const decorations = []
  doc.descendants((node, pos) => {
    if (node.isInline && comment.isInSet(node.marks)) {
      decorations.push(Decoration.inline(pos, pos + node.nodeSize, { class: 'comment-caret' }))
    }
  })
  return DecorationSet.create(doc, decorations)
}

const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes() { return { thread: { default: null, parseHTML: el => el.dataset.thread, renderHTML: a => ({ 'data-thread': a.thread }) } } },
  parseHTML() { return [{ tag: 'span[data-thread]' }] },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: 'comment-mark' }), 0] },
  addProseMirrorPlugins() {
    const type = this.type
    const key = new PluginKey('commentCaret')
    return [new Plugin({
      key,
      state: {
        init: (_, state) => commentCaretDecorations(state.doc, commentAtCaret(state, type)),
        apply(tr, decorations, oldState, state) {
          const comment = commentAtCaret(state, type)
          const previous = commentAtCaret(oldState, type)
          if (!tr.docChanged && comment?.attrs.thread === previous?.attrs.thread) return decorations
          return commentCaretDecorations(state.doc, comment)
        },
      },
      props: { decorations: state => key.getState(state) },
    })]
  },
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

export function commentDraftAnchor(editor, range) {
  if (!range) return null
  const { from, to } = range
  const { doc, schema } = editor.state
  if (from < 0 || from >= to || to > doc.content.size) return null
  const mark = schema.marks.comment
  let anchor = null
  doc.nodesBetween(from, to, (node, pos, parent) => {
    if (anchor !== null) return false
    if (node.isText && parent.type.allowsMarkType(mark) &&
        (mark.isInSet(node.marks) || !node.marks.some(other => other.type.excludes(mark)))) {
      anchor = Math.max(from, pos)
    }
    return anchor === null
  })
  return anchor
}

export function canAnchorComment(editor, range) {
  return commentDraftAnchor(editor, range) !== null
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
