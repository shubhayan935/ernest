import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import { tooltipTitle } from './tooltips.js'

const MarkdownTable = Table.extend({
  renderMarkdown(node, h) {
    const [header, ...rows] = node.content
    const row = cells => '| ' + cells.join(' | ') + ' |'
    const render = ({ content }) => row(content.map(cell => {
      const text = h.renderChildren(cell.content[0].content ?? []).replaceAll('\u001f', ' ')
      return text.replace(/\\.|\|/g, match => match === '|' ? '\\|' : match)
    }))
    const separator = row(header.content.map(cell => ({
      left: ':---', center: ':---:', right: '---:',
    })[cell.attrs?.align] ?? '---'))
    return '\n' + [render(header), separator, ...rows.map(render)].join('\n') + '\n'
  },
})

const ErnestStarterKit = StarterKit.extend({
  addExtensions() {
    return this.parent().map(extension =>
      extension.name === 'link' ? extension.extend({ addAttributes: tooltipTitle }) : extension)
  },
})

export const markdownExtensions = [
  ErnestStarterKit.configure({ undoRedo: false, link: { openOnClick: false } }),
  Markdown.configure({ markedOptions: { gfm: true } }),
  MarkdownTable.configure({ renderWrapper: true }), TableRow,
  TableCell.extend({ content: 'paragraph' }), TableHeader.extend({ content: 'paragraph' }),
]
