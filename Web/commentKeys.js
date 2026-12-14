export function commentNavigationShortcut(event) {
  if (!event.metaKey || !event.altKey || event.ctrlKey || event.shiftKey) return null
  if (event.key === 'ArrowUp') return 'previousComment'
  if (event.key === 'ArrowDown') return 'nextComment'
  return null
}
