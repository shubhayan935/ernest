import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import { HighlightedCodeBlock } from './codeBlock.js'
import { InlineMath, MathBlock } from './math.js'

const ErnestMarkdown = Markdown.extend({
  onBeforeCreate() {
    this.parent()
    const manager = this.editor.markdown
    const escape = manager.escapeMarkdownSyntax.bind(manager)
    manager.escapeMarkdownSyntax = text => escape(text).replaceAll('$', '\\$')
  },
})

const tableMathPipe = /(\\*)\|/g

function mapTableMath(content, replace) {
  return content.map(node => node.type === 'inlineMath'
    ? { ...node, attrs: { ...node.attrs, latex: node.attrs.latex.replace(tableMathPipe, replace) } }
    : node)
}

const MarkdownTable = Table.extend({
  parseMarkdown(token, h) {
    const table = Table.config.parseMarkdown(token, h)
    for (const row of table.content) {
      for (const cell of row.content) {
        const paragraph = cell.content[0]
        // Marked has already stripped the pipe's escape; undo the doubled LaTeX backslashes.
        paragraph.content = mapTableMath(paragraph.content ?? [], (_, slashes) => slashes.slice(Math.floor(slashes.length / 2)) + '|')
      }
    }
    return table
  },
  renderMarkdown(node, h) {
    const [header, ...rows] = node.content
    const row = cells => '| ' + cells.join(' | ') + ' |'
    const render = ({ content }) => row(content.map(cell => {
      const content = mapTableMath(cell.content[0].content ?? [], (_, slashes) => slashes + slashes + '\\|')
      const text = h.renderChildren(content).replaceAll('\u001f', ' ')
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
  ErnestMarkdown.configure({ markedOptions: { gfm: true } }),
  MarkdownTable.configure({ renderWrapper: true }), TableRow,
  TableCell.extend({ content: 'paragraph' }), TableHeader.extend({ content: 'paragraph' }),
]
