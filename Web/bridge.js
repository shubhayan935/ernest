let sequence = 0
const pending = new Map()

window.ernest = {
  receive({ seq, result, error }) {
    const callbacks = pending.get(seq)
    if (!callbacks) return
    pending.delete(seq)
    if (error) callbacks.reject(new Error(error))
    else callbacks.resolve(result)
  },
  command(name) { window.dispatchEvent(new CustomEvent('ernest-command', { detail: name })) },
  remoteChange(id) { window.dispatchEvent(new CustomEvent('ernest-reload', { detail: id })) },
  focusPage(id) { window.dispatchEvent(new CustomEvent('ernest-focus-page', { detail: id })) },
  renamePage(change) { window.dispatchEvent(new CustomEvent('ernest-rename-page', { detail: change })) },
  removePage(id) { window.dispatchEvent(new CustomEvent('ernest-remove-page', { detail: id })) },
}

export function native(action, params = {}) {
  return new Promise((resolve, reject) => {
    const bridge = window.webkit?.messageHandlers?.ernest
    if (!bridge) { reject(new Error('Open Ernest.app to use your local library.')); return }
    const seq = ++sequence
    pending.set(seq, { resolve, reject })
    bridge.postMessage({ action, params, seq })
  })
}
