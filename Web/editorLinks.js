const pagePrefix = 'ernest://page/'

function anchorAt(target) {
  return target?.closest?.('a[href]')
}

export function editorCommentThread(target) {
  return target?.closest?.('[data-thread]')?.dataset.thread
}

function editorLinkTarget(target) {
  const href = anchorAt(target)?.getAttribute('href')
  if (!href) return null
  if (href.startsWith(pagePrefix)) {
    try {
      const page = decodeURIComponent(href.slice(pagePrefix.length))
      return page ? { page } : null
    } catch { return null }
  }
  return /^(https?:|mailto:)/i.test(href) ? { href } : null
}

export function handleEditorLinkClick(event, commentPaneOpen, openPage, openURL) {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.shiftKey || event.ctrlKey) return false
  if (!event.metaKey && commentPaneOpen && editorCommentThread(event.target)) return false
  const link = editorLinkTarget(event.target)
  if (!link) return false
  if (link.page) openPage(link.page)
  else openURL(link.href)
  return true
}

export function handleEditorLinkDOMClick(event, followLink) {
  if (event.defaultPrevented || !anchorAt(event.target)) return false
  if (event.detail === 0 && !inlineMathFormulaAt(event.target)) followLink(event)
  event.preventDefault()
  return true
}

function inlineMathFormulaAt(target) {
  return target?.closest?.('.math-inline .math-formula')
}

export function handleInlineMathLinkClick(event, followLink) {
  if (!(event.detail > 0) || !inlineMathFormulaAt(event.target) || !followLink(event)) return
  event.preventDefault()
  event.stopPropagation()
}
