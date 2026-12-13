import { InputRule, Node } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'
import { mathView } from './mathView.js'

const blockFence = /^ {0,3}\$\$[ \t]*\n([\s\S]*?)^ {0,3}\$\$[ \t]*(?=\n|$)/m
const inlineFormula = /\$((?!\s)(?:\\[^\r\n]|[^\\$`\r\n])+?(?<!\s))\$/
const inlineInput = /(?<![\\$])\$((?!\s)(?:\\[^\r\n]|[^\\$`\r\n])+?(?<!\s))\$$/
const inlineEntities = { '&': '&amp;', '$': '&#36;', '`': '&#96;' }
const inlineCharacters = { '&amp;': '&', '&#36;': '$', '&#96;': '`' }
const numericLatex = /^(?:\\relax )*\.?\d/
const currencyStart = /^\.?\d/

function encodeInlineLatex(latex) {
  const encoded = latex.replace(/\\.|[&$`]/g, match => inlineEntities[match] ?? match)
  return numericLatex.test(latex) ? '\\relax ' + encoded : encoded
}

function decodeInlineLatex(latex) {
  const source = numericLatex.test(latex) ? latex.replace(/^\\relax /, '') : latex
  return source.replace(/\\.|&(?:amp|#36|#96);/g, match => inlineCharacters[match] ?? match)
}

function blockToken(source) {
  const match = blockFence.exec(source)
  if (match?.index === 0) {
    return { type: 'mathBlock', raw: match[0], latex: match[1].replace(/\n$/, '') }
  }
}

function inlineToken(source, tokens) {
  // A delimiter in a literal run of dollars isn't an inline opener.
  const previous = tokens.at(-1)
  if (previous?.type === 'text' && previous.raw.endsWith('$')) return
  const match = inlineFormula.exec(source)
  if (match?.index !== 0 ||
      (currencyStart.test(match[1]) && currencyStart.test(source.slice(match[0].length)))) return
  return { type: 'inlineMath', raw: match[0], latex: decodeInlineLatex(match[1]) }
}

function mathNode(name, inline, tokenize, start, delimit) {
  const tag = inline ? 'span' : 'div'
  return Node.create({
    name,
    inline,
    group: inline ? 'inline' : 'block',
    atom: true,
    addAttributes: () => ({ latex: { default: '' } }),
    parseHTML: () => [{ tag: tag + '[data-' + name + ']', getAttrs: el => ({ latex: el.getAttribute('data-latex') ?? '' }) }],
    renderHTML: ({ node }) => [tag, { ['data-' + name]: '', 'data-latex': node.attrs.latex }, node.attrs.latex],
    renderText: ({ node }) => delimit(node.attrs.latex),
    renderMarkdown: node => delimit(node.attrs.latex),
    markdownTokenizer: { name, level: inline ? 'inline' : 'block', tokenize, start },
    parseMarkdown: (token, h) => h.createNode(name, { latex: token.latex }),
    addNodeView: () => mathView,
  })
}

export const MathBlock = mathNode(
  'mathBlock', false, blockToken, source => source.search(blockFence), latex => '$$\n' + latex + '\n$$',
).extend({
  addInputRules() {
    const { type } = this
    return [new InputRule({
      find: /^\$\$(?: |\n)$/,
      handler: ({ state, range }) => {
        const { tr } = state
        const pos = tr.doc.resolve(range.from)
        if (pos.parent.type.name !== 'paragraph' || pos.parentOffset || range.to !== pos.end()) return null
        const parent = pos.node(-1)
        const index = pos.index(-1)
        if (!parent.canReplaceWith(index, index + 1, type)) return null

        const start = pos.before()
        tr.replaceWith(start, pos.after(), type.create())
        const next = start + 1
        const paragraph = pos.parent.type
        const after = tr.doc.resolve(next).nodeAfter
        if (!after?.isTextblock && parent.canReplaceWith(index + 1, index + 1, paragraph)) {
          tr.insert(next, paragraph.create())
        }
        tr.setSelection(Selection.near(tr.doc.resolve(next))).scrollIntoView()
      },
    })]
  },
})

export const InlineMath = mathNode(
  'inlineMath', true, inlineToken, '$', latex => '$' + latex + '$',
).extend({
  renderMarkdown: node => '$' + encodeInlineLatex(node.attrs.latex) + '$',
  addInputRules() {
    return [new InputRule({
      find: inlineInput,
      handler: ({ state, range, match }) => {
        const next = state.tr.doc.resolve(range.to).nodeAfter
        if (/^\d/.test(next?.text ?? '')) return null
        const math = this.type.create({ latex: match[1] })
        state.tr.replaceWith(range.from, range.to, math).scrollIntoView()
      },
    })]
  },
})
