const pagePrefix = 'ernest://page/'

function anchorAt(target) {
  return target?.closest?.('a[href]')
}

export function editorCommentThread(target) {
  return target?.closest?.('[data-thread]')?.dataset.thread
}

export function editorLinkTarget(target) {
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

export function handleEditorLinkClick(view, event, commentPaneOpen, openPage, openURL) {
  if (event.defaultPrevented || !anchorAt(event.target)) return false
  event.preventDefault()
  if (event.button !== 0 || event.altKey || event.shiftKey || event.ctrlKey) return true
  if (!event.metaKey && (!view.state.selection.empty || (commentPaneOpen && editorCommentThread(event.target)))) return true
  const link = editorLinkTarget(event.target)
  if (link?.page) openPage(link.page)
  else if (link?.href) openURL(link.href)
  return true
}
