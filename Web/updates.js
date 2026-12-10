export function releaseNotes(notes = []) {
  const feedback = [], also = []
  for (const note of notes) {
    const match = /^feedback:\s*(.+)$/is.exec(note)
    if (match) feedback.push(match[1].trim())
    else also.push(note)
  }
  return { feedback, also }
}

export function feedbackKey(text) {
  return text.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

export function restoredTabs(saved, pages) {
  if (!Array.isArray(saved)) return []
  const ids = new Set(pages.map(page => page.id))
  return [...new Set(saved.filter(id => ids.has(id)))]
}
