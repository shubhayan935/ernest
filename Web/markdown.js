import { TableKit } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'

export const markdownExtensions = [
  StarterKit.configure({ undoRedo: false, link: { openOnClick: false } }),
  Markdown.configure({ markedOptions: { gfm: true } }),
  TableKit.configure({ table: { renderWrapper: true } }),
]
