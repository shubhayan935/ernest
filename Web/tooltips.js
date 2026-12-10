export function showHoverTooltips(root, tooltip, timers = globalThis) {
  let target = null, pending
  const dismiss = () => {
    timers.clearTimeout(pending)
    tooltip.hidden = true
  }
  const enter = event => {
    const next = event.pointerType === 'touch' ? null : event.target.closest('[data-tooltip]')
    if (next === target) return
    const immediate = !tooltip.hidden
    dismiss()
    target = next
    if (!next || root.hasAttribute('data-context-menu-open')) return
    const show = () => {
      if (!root.contains(next) || root.hasAttribute('data-context-menu-open') || !next.dataset.tooltip) return
      tooltip.textContent = next.dataset.tooltip
      tooltip.hidden = false
      const bounds = next.getBoundingClientRect()
      const { offsetWidth: width, offsetHeight: height } = tooltip
      const { innerWidth, innerHeight } = root.ownerDocument.defaultView
      const left = Math.max(8, Math.min(innerWidth - width - 8, bounds.left + (bounds.width - width) / 2))
      const top = bounds.bottom + height + 6 <= innerHeight - 8 ? bounds.bottom + 6 : bounds.top - height - 6
      Object.assign(tooltip.style, { left: left + 'px', top: Math.max(8, top) + 'px' })
    }
    if (immediate) show()
    else pending = timers.setTimeout(show, 500)
  }
  const leave = () => { target = null; dismiss() }
  const handlers = {
    pointerover: enter,
    pointerleave: event => { if (event.target === root) leave() },
    pointerdown: dismiss, contextmenu: dismiss, scroll: dismiss, dragstart: dismiss,
  }
  for (const [name, handle] of Object.entries(handlers)) root.addEventListener(name, handle, true)
  const view = root.ownerDocument.defaultView
  view.addEventListener('blur', leave)
  return () => {
    leave()
    for (const [name, handle] of Object.entries(handlers)) root.removeEventListener(name, handle, true)
    view.removeEventListener('blur', leave)
  }
}

export function tooltipTitle() {
  return {
    ...this.parent?.(),
    title: {
      default: null,
      parseHTML: element => element.getAttribute('data-tooltip') ?? element.getAttribute('title'),
      renderHTML: ({ title }) => title ? { 'data-tooltip': title } : {},
    },
  }
}
