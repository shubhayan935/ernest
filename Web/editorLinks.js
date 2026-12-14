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

export function linkPreviewPosition(anchor, card, viewport) {
  const left = Math.max(8, Math.min(anchor.left, viewport.innerWidth - card.offsetWidth - 8))
  const below = anchor.bottom + 6
  const above = anchor.top - 6 - card.offsetHeight
  return { left, top: viewport.innerHeight - below >= anchor.top ? below : above }
}

export function observeEditorLinkHover(dom, card, show) {
  let anchor = null
  let closeTimer
  const view = dom.ownerDocument.defaultView
  const close = () => {
    clearTimeout(closeTimer)
    if (!anchor) return
    anchor = null
    show(null)
  }
  const over = event => {
    if (event.pointerType === 'touch' || event.buttons) return
    const next = anchorAt(event.target)
    if (anchor === next) { clearTimeout(closeTimer); return }
    close()
    const link = editorLinkTarget(next)
    if (!link) return
    anchor = next
    const bounds = Array.from(anchor.getClientRects()).find(rect => event.clientY >= rect.top && event.clientY <= rect.bottom)
      ?? anchor.getBoundingClientRect()
    show({ ...link, bounds })
  }
  const out = event => {
    if (!anchor || anchorAt(event.target) !== anchor || anchorAt(event.relatedTarget) === anchor) return
    if (card.current?.contains(event.relatedTarget)) return
    if (card.current?.hasAttribute('data-interactive')) {
      clearTimeout(closeTimer)
      closeTimer = setTimeout(close, 280)
    } else close()
  }
  const cardOver = event => {
    if (card.current?.contains(event.target)) clearTimeout(closeTimer)
  }
  const cardOut = event => {
    if (card.current?.contains(event.target) && !card.current.contains(event.relatedTarget) &&
        anchorAt(event.relatedTarget) !== anchor) {
      clearTimeout(closeTimer)
      closeTimer = setTimeout(close, 280)
    }
  }
  const pointerDown = event => { if (!card.current?.contains(event.target)) close() }
  dom.addEventListener('pointerover', over)
  dom.addEventListener('pointerout', out)
  view.addEventListener('pointerover', cardOver)
  view.addEventListener('pointerout', cardOut)
  view.addEventListener('pointerdown', pointerDown, true)
  const dismissEvents = ['blur', 'resize', 'scroll', 'contextmenu', 'keydown', 'dragstart']
  for (const type of dismissEvents) view.addEventListener(type, close, true)
  return () => {
    close()
    dom.removeEventListener('pointerover', over)
    dom.removeEventListener('pointerout', out)
    view.removeEventListener('pointerover', cardOver)
    view.removeEventListener('pointerout', cardOut)
    view.removeEventListener('pointerdown', pointerDown, true)
    for (const type of dismissEvents) view.removeEventListener(type, close, true)
  }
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
