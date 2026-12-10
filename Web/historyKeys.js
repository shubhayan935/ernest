export function handleHistoryKey(event, run) {
  if (event.defaultPrevented || event.isComposing || event.nativeEvent?.isComposing ||
      event.keyCode === 229 || event.nativeEvent?.keyCode === 229 ||
      !event.metaKey || event.ctrlKey || event.altKey ||
      event.key.toLowerCase() !== 'z' || !event.target.closest?.('.tiptap') ||
      event.target.closest('input, textarea, select')) return
  event.preventDefault()
  run(event.shiftKey ? 'redo' : 'undo')
}
