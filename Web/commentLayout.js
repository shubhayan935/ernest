const laneInset = 16
const textGap = 12
const markerWidth = 20

export function commentLaneBounds(rightMargin) {
  const cardWidth = Math.min(218, rightMargin - laneInset - textGap)
  if (cardWidth >= 156) return { mode: 'cards', width: cardWidth, right: rightMargin - textGap - cardWidth }
  const width = Math.max(0, Math.min(markerWidth, rightMargin))
  return { mode: 'markers', width, right: Math.max(0, rightMargin - width - 4) }
}

export function placeCommentCards(cards, documentEnd) {
  let nextTop = 0
  return [...cards].sort((a, b) => (a.anchor ?? Infinity) - (b.anchor ?? Infinity))
    .map(({ card, anchor, height }) => {
      const top = Math.max(nextTop, anchor ?? documentEnd)
      nextTop = top + height + 12
      return { card, top }
    })
}

export function observeCommentLayout(editor, scroller, article, lane, draftAnchor) {
  const entries = Array.from(lane.children)
  let frame
  function position() {
    const laneTop = lane.getBoundingClientRect().top
    const articleBounds = article.getBoundingClientRect()
    const rightMargin = scroller.getBoundingClientRect().left + scroller.clientWidth - articleBounds.right
    const { mode, width, right } = commentLaneBounds(rightMargin)
    lane.dataset.mode = mode
    lane.style.width = width + 'px'
    lane.style.right = right + 'px'

    const anchors = new Map()
    for (const mark of editor.view.dom.querySelectorAll('.comment-mark[data-thread]')) {
      if (!anchors.has(mark.dataset.thread)) {
        const rect = mark.getClientRects()[0]
        if (rect) anchors.set(mark.dataset.thread, rect.top - laneTop)
      }
    }
    const draftTop = draftAnchor === null ? undefined : editor.view.coordsAtPos(draftAnchor, 1).top - laneTop
    const placements = placeCommentCards(entries.map(card => ({
      card,
      anchor: card.dataset.thread ? anchors.get(card.dataset.thread) : draftTop,
      height: card.getBoundingClientRect().height,
    })), articleBounds.bottom - laneTop)
    for (const { card, top } of placements) card.style.top = top + 'px'
    const last = placements.at(-1)
    lane.style.height = (last ? last.top + last.card.offsetHeight + 20 : 0) + 'px'
  }

  position()
  const observer = new ResizeObserver(position)
  for (const element of [scroller, article, ...entries]) observer.observe(element)
  article.addEventListener('load', position, true)
  document.fonts.addEventListener('loadingdone', position)
  const onTransaction = ({ transaction, appendedTransactions }) => {
    if (transaction.docChanged || appendedTransactions.some(tr => tr.docChanged)) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(position)
    }
  }
  editor.on('transaction', onTransaction)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    article.removeEventListener('load', position, true)
    document.fonts.removeEventListener('loadingdone', position)
    editor.off('transaction', onTransaction)
  }
}
