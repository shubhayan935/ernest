import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { common, createLowlight } from 'lowlight'
import { createDropdown } from './dropdown.js'

const highlighter = createLowlight(common)
const withoutIni = highlighter.listLanguages().filter(language => language !== 'ini')
const iniLine = /^[ \t]*(?:\[[^\r\n]+\][ \t]*(?:[;#].*)?$|(?:[\w.-]+|"[^"\r\n]+"|'[^'\r\n]+')[ \t]*=)/m
const lowlight = {
  ...highlighter,
  highlightAuto(code) {
    return highlighter.highlightAuto(code, { subset: iniLine.test(code) ? undefined : withoutIni })
  },
}
const labels = {
  arduino: 'Arduino', bash: 'Bash', c: 'C', cpp: 'C++', csharp: 'C#', css: 'CSS', diff: 'Diff',
  go: 'Go', graphql: 'GraphQL', ini: 'INI', java: 'Java', javascript: 'JavaScript', json: 'JSON',
  kotlin: 'Kotlin', less: 'Less', lua: 'Lua', makefile: 'Makefile', markdown: 'Markdown',
  objectivec: 'Objective-C', perl: 'Perl', php: 'PHP', 'php-template': 'PHP template',
  plaintext: 'Plain text', python: 'Python', 'python-repl': 'Python REPL', r: 'R', ruby: 'Ruby',
  rust: 'Rust', scss: 'SCSS', shell: 'Shell session', sql: 'SQL', swift: 'Swift',
  typescript: 'TypeScript', vbnet: 'VB.NET', wasm: 'WebAssembly', xml: 'HTML / XML', yaml: 'YAML',
}
const languages = lowlight.listLanguages()
  .map(language => [language, labels[language] ?? language])
  .sort((a, b) => a[1].localeCompare(b[1]))
const autoLanguage = ['', 'Auto-detect']
const languageOptions = [autoLanguage, ...languages]

export const HighlightedCodeBlock = CodeBlockLowlight.extend({
  renderMarkdown(node, h) {
    const body = node.content ? h.renderChildren(node.content) : ''
    let length = 3
    for (const run of body.matchAll(/`+/g)) length = Math.max(length, run[0].length + 1)
    const fence = '`'.repeat(length)
    return fence + (node.attrs?.language || '') + '\n' + body + '\n' + fence
  },

  addNodeView() {
    const { languageClassPrefix } = this.options
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div')
      dom.className = 'code-block'
      const toolbar = document.createElement('div')
      toolbar.className = 'code-block-toolbar'
      toolbar.contentEditable = 'false'
      const picker = createDropdown('Code block language', value => {
        const pos = getPos()
        if (!editor.isEditable || typeof pos !== 'number') return
        editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, language: value || null }))
      })
      toolbar.append(picker.element)
      const pre = document.createElement('pre')
      const code = document.createElement('code')
      code.spellcheck = false
      pre.append(code)
      dom.append(toolbar, pre)

      function showLanguage(language) {
        const items = language && !languages.some(([value]) => value === language)
          ? [autoLanguage, [language, language], ...languages] : languageOptions
        picker.set(items, language ?? '')
        code.className = language ? languageClassPrefix + language : ''
      }
      showLanguage(node.attrs.language)

      return {
        dom,
        contentDOM: code,
        stopEvent: event => toolbar.contains(event.target),
        ignoreMutation: mutation => mutation.type !== 'selection' && !code.contains(mutation.target),
        destroy: picker.destroy,
        update(next) {
          if (next.type !== node.type) return false
          if (next.attrs.language !== node.attrs.language) showLanguage(next.attrs.language)
          node = next
          return true
        },
      }
    }
  },
}).configure({ lowlight })
