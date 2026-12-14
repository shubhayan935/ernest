export const blocks = [
  ['Text', 'Plain writing', 'page', 'block0', '⌘ ⌥ 0', ['plain paragraph', 'normal body']],
  ['Heading 1', 'Big section heading', 'H1', 'block1', '⌘ ⌥ 1', ['big title', 'large header']],
  ['Heading 2', 'Medium heading', 'H2', 'block2', '⌘ ⌥ 2', ['section', 'subtitle']],
  ['Heading 3', 'Small heading', 'H3', 'block3', '⌘ ⌥ 3', ['subheading']],
  ['Bulleted list', 'Simple list', 'list', 'block5', '⌘ ⌥ 5', ['points', 'unordered list']],
  ['Numbered list', 'List with numbers', 'list', 'block6', '⌘ ⌥ 6', ['ordered steps']],
  ['Checklist', 'Things to do', 'check', 'block4', '⌘ ⌥ 4', ['tasks', 'to do', 'checkbox']],
  ['Quote', 'Quote someone', 'page', 'block7', '⌘ ⌥ 7', ['citation', 'blockquote']],
  ['Math', 'LaTeX equation', 'code', 'mathBlock', '', ['equation', 'latex', 'formula']],
  ['Callout', 'Box that stands out', 'page', 'block9', '⌘ ⌥ 9', ['note box', 'tip', 'warning']],
  ['Divider', 'Line between sections', 'page', 'divider', '', ['horizontal rule', 'line separator']],
  ['Code block', 'Code, kept as typed', 'code', 'block8', '⌘ ⌥ 8', ['snippet', 'programming']],
  ['Canvas', 'Boxes and arrows', 'canvas', 'canvas', '', ['diagram', 'whiteboard', 'flowchart', 'mind map']],
  ['Image', 'Upload or paste', 'image', 'image', '', ['picture', 'photo']],
  ['Sub-page', 'A page inside this one', 'page', 'newChild', '⌘ ⇧ N', ['nested page']],
  ["Today's date", 'Insert today', 'page', 'date', '', ['calendar']],
  ['Current time', 'Insert the time', 'page', 'time', '', ['clock', 'now']],
  ['Hyperlink', 'Link to a site or page', 'link', 'link', '', ['URL', 'link']],
  ['Table of contents', 'List of headings', 'list', 'outline', '', ['outline']],
  ['Highlight', 'Mark text in a soft color', 'page', 'highlight', '⌘ ⇧ H', ['mark']],
  ['Text color', 'Color the text', 'page', 'textColor', '', ['red text']],
  ['Duplicate', 'Make another copy', 'page', 'duplicate', '⌘ D', ['copy block']],
  ['Delete', 'Remove this block', 'trash', 'deleteBlock', '', ['remove']],
  ['Comment', 'Add a comment', 'comment', 'comment', '⌘ ⇧ M', ['feedback', 'discussion']],
]
export const commands = [
  ['Dark mode', '', 'moon', 'theme', '⌘ ⇧ L', ['theme', 'light mode', 'appearance']],
  ['Focus mode', '', 'page', 'focus', '⌘ ⇧ F', ['distraction free']],
  ['Export as PDF', '', 'page', 'exportPDF', '', ['print document', 'save PDF']],
  ['New page', '', 'plus', 'newPage', '⌘ N', ['create page', 'new document']],
  ['Typewriter mode', '', 'page', 'typewriter', '⌘ ⌥ T', ['center writing line']],
  ['Import Markdown', '', 'page', 'import', '', ['open file', 'import folder']],
  ['Upload to Google Docs', '', 'googleDocs', 'googleUpload', '', ['export to google docs', 'share as google doc', 'sync with google drive']],
  ['All shortcuts', '', 'list', 'shortcuts', '⌘ /', ['keyboard shortcuts', 'help']],
  ['Add or remove TODO', '', 'check', 'toggleTodo', '', ['task list', 'reminder']],
  ['Feedback notes', '', 'flag', 'feedbackList', '', ['feedback', 'feature request']],
  ['Page history', '', 'page', 'history', '', ['versions', 'undo']],
  ['Settings', '', 'page', 'settings', '⌘ ,', ['preferences']],
  ['Reveal Markdown in Finder', '', 'page', 'reveal', '', ['show local files', 'library folder']],
  ['Move page to Trash', 'Recover it from the macOS Trash', 'trash', 'trash', '', ['delete page']],
]
export const vectors = entries => entries.map(([title, description, , , , alternatives]) => [title, description, ...alternatives].filter(Boolean))

export const blockCommands = {
  block0: chain => chain.setParagraph(),
  block1: chain => chain.toggleHeading({ level: 1 }),
  block2: chain => chain.toggleHeading({ level: 2 }),
  block3: chain => chain.toggleHeading({ level: 3 }),
  block4: chain => chain.toggleTaskList(),
  block5: chain => chain.toggleBulletList(),
  block6: chain => chain.toggleOrderedList(),
  block7: chain => chain.toggleBlockquote(),
  block8: chain => chain.toggleCodeBlock(),
  block9: chain => chain.toggleWrap('callout'),
}

export function searchCommand(overlay, editor) {
  if (overlay === 'search') return 'close'
  if (!editor || editor.state.selection.empty) return 'open'
  return editor.can().setLink({ href: 'https://example.com' }) ? 'link' : 'open'
}
