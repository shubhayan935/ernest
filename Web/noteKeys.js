export function noteKey(event, commit) {
  if (event.key === 'Enter' && (event.metaKey || !event.shiftKey) &&
      !event.isComposing && !event.nativeEvent?.isComposing &&
      event.keyCode !== 229 && event.nativeEvent?.keyCode !== 229) {
    event.preventDefault()
    commit()
  }
}
