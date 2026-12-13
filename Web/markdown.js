import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import { HighlightedCodeBlock } from './codeBlock.js'
import { InlineMath, MathBlock } from './math.js'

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

export const markdownExtensions = [
  StarterKit.configure({ codeBlock: false, undoRedo: false, link: { openOnClick: false, protocols: ['ernest'] } }),
  HighlightedCodeBlock,
  MathBlock, InlineMath,
  Markdown.configure({ markedOptions: { gfm: true } }),
  MarkdownTable.configure({ renderWrapper: true }), TableRow,
  TableCell.extend({ content: 'paragraph' }), TableHeader.extend({ content: 'paragraph' }),
]
