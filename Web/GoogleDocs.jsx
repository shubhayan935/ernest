import React, { useRef, useState } from 'react'

export function GoogleDocsLogo({ size = 16 }) {
  return <svg className="google-docs-logo" width={size * 64 / 88} height={size} viewBox="0 0 64 88" aria-hidden="true">
    <path fill="#3086F6" d="M58 88H6c-3.3 0-6-2.7-6-6V6c0-3.3 2.7-6 6-6h36l22 22v60c0 3.3-2.7 6-6 6z" />
    <path fill="#0C67D6" d="M42 0l22 22H42V0z" />
    <path fill="#FDFFFF" d="M50 39H14v-5h36v5zm0 7H14v5h36v-5zM40 58H14v5h26v-5z" />
  </svg>
}

export function ConnectGoogleDocs({ clientID, message, connect, dismiss }) {
  const [id, setID] = useState(clientID ?? '')
  const [secret, setSecret] = useState('')
  const [problem, setProblem] = useState('')
  const file = useRef(null)
  const ready = id.trim() && secret.trim()
  async function load(chosen) {
    try {
      const client = Object.values(JSON.parse(await chosen.text())).find(value => value?.client_id) ?? {}
      if (!client.client_id || !client.client_secret) throw new Error()
      setID(client.client_id); setSecret(client.client_secret); setProblem('')
    } catch { setProblem('Choose the client_secret JSON file you downloaded from Google Cloud.') }
  }
  const submit = () => { if (ready) connect(id.trim(), secret.trim()) }
  return <div className="veil update-connect" onKeyDown={event => { if (event.key === 'Escape') dismiss() }}>
    <section className="panel update-sheet google-connect" role="dialog" aria-modal="true" aria-label="Connect Google Docs">
      <GoogleDocsLogo size={34} /><h2>Connect Google Docs</h2>
      <p>Paste your Desktop OAuth client or import its JSON file. Ernest keeps both in your Keychain.</p>
      <label>Client ID<input value={id} spellCheck={false} autoCorrect="off" autoCapitalize="off" onChange={e => setID(e.target.value)} /></label>
      <label>Client secret<input type="password" autoFocus value={secret} onChange={e => setSecret(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') submit() }} /></label>
      {(problem || message) && <p role="alert">{problem || message}</p>}
      <div className="update-actions"><button className="google-file" onClick={() => file.current.click()}>Import JSON…</button>
        <button onClick={dismiss}>Not now</button>
        <button className="filled" disabled={!ready} onClick={submit}>Connect</button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden
        onChange={e => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = '' }} />
    </section>
  </div>
}
