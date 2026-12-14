export function createPageHistory() {
  const past = []
  const future = []
  let pending = Promise.resolve()
  function enqueue(task) {
    const result = pending.then(task)
    pending = result.catch(() => {})
    return result
  }
  return {
    perform: change => enqueue(async () => {
      const command = await change()
      if (!command) return
      past.push(command)
      future.length = 0
    }),
    clearRedo() { future.length = 0 },
    move(redo, beforeMove, fallback) {
      return enqueue(async () => {
        if (beforeMove?.()) return true
        const from = redo ? future : past
        const to = redo ? past : future
        const command = from.at(-1)
        if (!command) return fallback?.() ?? false
        await command[redo ? 'redo' : 'undo']()
        from.pop()
        to.push(command)
        return true
      })
    },
  }
}
