export function noteKey(event, commit, { singleLine = false } = {}) {
  if (event.key === 'Enter' && (singleLine || event.metaKey || !event.shiftKey) &&
      !event.isComposing && !event.nativeEvent?.isComposing &&
      event.keyCode !== 229 && event.nativeEvent?.keyCode !== 229) {
    event.preventDefault()
    commit()
  }
}

export function singleLineNote(text) {
  return text.replace(/\r\n|[\r\n\u2028\u2029]/g, ' ')
}

export function pasteSingleLineNote(event, change) {
  const pasted = event.clipboardData.getData('text/plain')
  const text = singleLineNote(pasted)
  if (text === pasted) return
  event.preventDefault()
  const input = event.currentTarget
  input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end')
  change(input.value)
}
