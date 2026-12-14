let nextId = 0

export function dropdownIndex(options, current, key, query = key) {
  const last = options.length - 1
  if (key === 'ArrowDown') return Math.min(last, current + 1)
  if (key === 'ArrowUp') return Math.max(0, current - 1)
  if (key === 'Home') return 0
  if (key === 'End') return last
  const start = current + (query.length === 1 ? 1 : 0)
  for (let offset = 0; offset < options.length; offset++) {
    const index = (start + offset) % options.length
    if (options[index][1].toLocaleLowerCase().startsWith(query)) return index
  }
  return current
}

export function dropdownPosition(anchor, width, height, viewportWidth, viewportHeight, align) {
  const inset = 8, gap = 4
  const below = Math.max(0, viewportHeight - anchor.bottom - gap - inset)
  const above = Math.max(0, anchor.top - gap - inset)
  const down = height <= below || below >= above
  const maxHeight = Math.min(height, down ? below : above)
  return {
    left: Math.max(inset, Math.min(align === 'start' ? anchor.left : anchor.right - width, viewportWidth - width - inset)),
    top: down ? anchor.bottom + gap : anchor.top - gap - maxHeight,
    maxHeight,
  }
}

export function createDropdown(label, change, { placeholder = '', align } = {}) {
  const element = document.createElement('div')
  const control = document.createElement('button')
  const list = document.createElement('div')
  element.className = 'dropdown'
  control.type = 'button'
  control.className = 'dropdown-trigger'
  control.setAttribute('role', 'combobox')
  control.setAttribute('aria-label', label)
  control.setAttribute('aria-expanded', 'false')
  list.id = 'dropdown-' + ++nextId
  list.className = 'menu-surface dropdown-options'
  list.setAttribute('popover', 'manual')
  list.setAttribute('role', 'listbox')
  list.setAttribute('aria-label', label)
  control.setAttribute('aria-controls', list.id)
  element.append(control, list)

  let options = [], selected = -1, active = -1, query = '', typedAt = 0
  const isOpen = () => list.matches(':popover-open')
  function activate(index) {
    list.children[active]?.removeAttribute('data-active')
    active = index
    const option = list.children[active]
    if (!option) { control.removeAttribute('aria-activedescendant'); return }
    option.setAttribute('data-active', '')
    control.setAttribute('aria-activedescendant', option.id)
    const { top, bottom } = option.getBoundingClientRect()
    const bounds = list.getBoundingClientRect()
    if (top < bounds.top) list.scrollTop += top - bounds.top
    else if (bottom > bounds.bottom) list.scrollTop += bottom - bounds.bottom
  }
  function place() {
    const anchor = control.getBoundingClientRect()
    list.style.minWidth = anchor.width + 'px'
    list.style.maxHeight = ''
    const { offsetWidth: width, offsetHeight: height } = list
    const position = dropdownPosition(anchor, width, height, innerWidth, innerHeight, align)
    Object.assign(list.style, { left: position.left + 'px', top: position.top + 'px', maxHeight: position.maxHeight + 'px' })
  }
  function clear() {
    control.setAttribute('aria-expanded', 'false')
    activate(-1)
    query = ''
    typedAt = 0
    window.removeEventListener('pointerdown', dismiss, true)
    window.removeEventListener('resize', place)
    window.removeEventListener('scroll', follow, true)
  }
  function close() {
    if (isOpen()) list.hidePopover()
    clear()
  }
  function dismiss(event) {
    if (!element.contains(event.target)) close()
  }
  function follow(event) {
    if (event.target === list) return
    const anchor = control.getBoundingClientRect()
    if (anchor.bottom < 0 || anchor.top > innerHeight) close()
    else place()
  }
  function open(index) {
    if (!options.length) return
    control.focus({ preventScroll: true })
    list.showPopover()
    control.setAttribute('aria-expanded', 'true')
    place()
    activate(index)
    window.addEventListener('pointerdown', dismiss, true)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', follow, true)
  }
  function choose(index) {
    close()
    if (options[index] && index !== selected) change(options[index][0])
  }
  control.addEventListener('click', () => {
    if (isOpen()) close()
    else open(Math.max(0, selected))
  })
  control.addEventListener('blur', close)
  list.addEventListener('mousedown', event => {
    if (event.target.closest('[role=option]')) event.preventDefault()
  })
  list.addEventListener('click', event => {
    const option = event.target.closest('[role=option]')
    if (option) choose(Number(option.dataset.index))
  })
  control.addEventListener('keydown', event => {
    const { key } = event
    if (key === 'Tab') { close(); return }
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
    const openNow = isOpen()
    if ((key === 'Escape' && !openNow) || (!['Escape', 'Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key) && key.length !== 1)) return
    event.preventDefault()
    event.stopPropagation()
    if (key === 'Escape') { close(); return }
    if (key === 'Enter' || key === ' ') {
      if (openNow) choose(active)
      else open(Math.max(0, selected))
      return
    }
    if (key.length === 1) {
      const letter = key.toLocaleLowerCase()
      const now = performance.now()
      query = now - typedAt > 600 || query === letter ? letter : query + letter
      typedAt = now
      const next = dropdownIndex(options, openNow ? active : Math.max(0, selected), key, query)
      if (openNow) activate(next)
      else open(next)
    } else if (openNow) activate(dropdownIndex(options, active, key))
    else open(key === 'Home' ? 0 : key === 'End' ? options.length - 1 : Math.max(0, selected))
  })

  return {
    element,
    set(items, value) {
      if (options !== items) {
        close()
        options = items
        list.replaceChildren(...items.map(([, text], index) => {
          const option = document.createElement('div')
          option.id = list.id + '-' + index
          option.className = 'menu-row dropdown-option'
          option.setAttribute('role', 'option')
          option.dataset.index = index
          option.textContent = text
          return option
        }))
      }
      selected = options.findIndex(([id]) => id === value)
      control.textContent = options[selected]?.[1] ?? placeholder
      Array.from(list.children).forEach((option, index) => option.setAttribute('aria-selected', String(index === selected)))
    },
    destroy: close,
  }
}
