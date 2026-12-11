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
  openPage(id) { window.dispatchEvent(new CustomEvent('ernest-open-page', { detail: id })) },
  remoteChange(id) { window.dispatchEvent(new CustomEvent('ernest-reload', { detail: id })) },
  googleSync(status) { window.dispatchEvent(new CustomEvent('ernest-google', { detail: status })) },
  googleConflict(id) { window.dispatchEvent(new CustomEvent('ernest-google-conflict', { detail: id })) },
  updateStatus(status) { window.dispatchEvent(new CustomEvent('ernest-update', { detail: status })) },
  async flushForQuit() {
    const request = { flush: null }
    window.dispatchEvent(new CustomEvent('ernest-flush', { detail: request }))
    return request.flush ? await request.flush : true
  },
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
