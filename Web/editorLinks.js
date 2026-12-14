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

export function linkPreviewPosition(anchor, card, viewport, links = []) {
  const { offsetWidth: width, offsetHeight: height } = card
  const maxLeft = viewport.innerWidth - width - 8
  const maxTop = viewport.innerHeight - height - 8
  const left = Math.max(8, Math.min(anchor.left, maxLeft))
  const below = anchor.bottom + 6
  const above = anchor.top - 6 - height
  const top = Math.max(8, Math.min(anchor.top, maxTop))
  const candidates = [
    { left, top: below },
    { left, top: above },
    { left: anchor.right + 12, top },
    { left: anchor.left - width - 12, top },
  ].filter(point => point.left >= 8 && point.left <= maxLeft && point.top >= 8 && point.top <= maxTop)
  const overlaps = point => links.reduce((area, rect) => area +
    Math.max(0, Math.min(point.left + width, rect.right) - Math.max(point.left, rect.left)) *
    Math.max(0, Math.min(point.top + height, rect.bottom) - Math.max(point.top, rect.top)), 0)
  return candidates.reduce((best, point) => !best || overlaps(point) < overlaps(best) ? point : best, null)
    ?? { left, top }
}

export function observeEditorLinkHover(dom, card, show, restoreFocus) {
  let anchor = null
  let closeTimer
  const view = dom.ownerDocument.defaultView
  const close = () => {
    clearTimeout(closeTimer)
    if (!anchor) return
    anchor = null
    show(null)
  }
  const delayClose = () => {
    clearTimeout(closeTimer)
    closeTimer = setTimeout(() => {
      if (!card.current?.contains(dom.ownerDocument.activeElement)) close()
    }, 280)
  }
  const over = event => {
    if (event.pointerType === 'touch' || event.buttons) return
    const next = anchorAt(event.target)
    if (anchor === next) { clearTimeout(closeTimer); return }
    const link = editorLinkTarget(next)
    if (!link) return
    close()
    anchor = next
    const bounds = Array.from(anchor.getClientRects()).find(rect => event.clientY >= rect.top && event.clientY <= rect.bottom)
      ?? anchor.getBoundingClientRect()
    show({ ...link, bounds })
  }
  const out = event => {
    if (!anchor || anchorAt(event.target) !== anchor || anchorAt(event.relatedTarget) === anchor) return
    if (card.current?.contains(event.relatedTarget)) return
    if (card.current?.hasAttribute('data-interactive')) delayClose()
    else close()
  }
  const cardOver = event => {
    if (card.current?.contains(event.target)) clearTimeout(closeTimer)
  }
  const cardOut = event => {
    if (card.current?.contains(event.target) && !card.current.contains(event.relatedTarget) &&
        anchorAt(event.relatedTarget) !== anchor) delayClose()
  }
  const pointerDown = event => { if (!card.current?.contains(event.target)) close() }
  const keyDown = event => {
    const preview = card.current
    if (event.key === 'Escape') {
      const target = anchor
      const fromCard = preview?.contains(event.target)
      close()
      if (fromCard && target) {
        event.preventDefault()
        restoreFocus(target)
      }
      return
    }
    if (preview?.contains(event.target)) return
    if (event.key === 'Tab' && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const button = preview?.querySelector('button:not(:disabled)')
      if (button) {
        event.preventDefault()
        clearTimeout(closeTimer)
        button.focus()
        return
      }
    }
    close()
  }
  const focusOut = event => {
    if (card.current?.contains(event.target) && !card.current.contains(event.relatedTarget)) close()
  }
  const blur = event => { if (event.target === view) close() }
  dom.addEventListener('pointerover', over)
  dom.addEventListener('pointerout', out)
  view.addEventListener('pointerover', cardOver)
  view.addEventListener('pointerout', cardOut)
  view.addEventListener('pointerdown', pointerDown, true)
  view.addEventListener('keydown', keyDown, true)
  view.addEventListener('focusout', focusOut)
  view.addEventListener('blur', blur)
  const dismissEvents = ['resize', 'scroll', 'contextmenu', 'dragstart']
  for (const type of dismissEvents) view.addEventListener(type, close, true)
  return () => {
    close()
    dom.removeEventListener('pointerover', over)
    dom.removeEventListener('pointerout', out)
    view.removeEventListener('pointerover', cardOver)
    view.removeEventListener('pointerout', cardOut)
    view.removeEventListener('pointerdown', pointerDown, true)
    view.removeEventListener('keydown', keyDown, true)
    view.removeEventListener('focusout', focusOut)
    view.removeEventListener('blur', blur)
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
