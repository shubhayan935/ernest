import React, { useEffect, useState } from 'react'
import { Icon } from './icons'
import { feedbackKey, releaseNotes } from './updates'

export function UpdateLogo({ size, state, progress = 0 }) {
  const rings = [[158, 18, 1], [106, 14, .9], [53, 8, .75], [0, 1, .42]]
  return <svg className="update-logo" data-state={state} aria-hidden="true" width={size} height={size} viewBox="-178 -178 356 356" fill="currentColor">
    {rings.flatMap(([distance, count, weight], ring) => Array.from({ length: count }, (_, i) => {
      const angle = -Math.PI / 2 + i * 2 * Math.PI / count
      const y = distance * Math.sin(angle)
      const height = (160 + y) / 320
      const radius = ((size <= 24 ? 13 : size <= 40 ? 10 : 6) + 13 * (1 - height) ** .75) * weight
      return <circle key={ring + ':' + i} cx={distance * Math.cos(angle)} cy={y} r={radius}
        data-filled={progress >= height} style={{ '--ring': 3 - ring }} />
    }))}
  </svg>
}

export function Shipped({ version }) {
  return <span className="shipped"><Icon name="check" size={11} />{version ? 'Shipped in ' + version : 'Shipped'}</span>
}

function Mark({ state, progress }) {
  return <span className="update-mark"><UpdateLogo size={22} state={state} progress={progress} /></span>
}

export function UpdateToast({ status, version, hidden, dismiss, send, feedback, openFeedback }) {
  const [expanded, setExpanded] = useState(false)
  useEffect(() => setExpanded(false), [status.state])
  const { state } = status
  if (!['available', 'downloading', 'error', 'current', 'checking'].includes(state)) return null
  const ready = state === 'available'
  const failed = state === 'error'
  const download = state === 'downloading'
  const percent = Math.floor((status.progress ?? 0) * 100)
  const { feedback: fixed, also } = releaseNotes(status.notes)
  const title = {
    available: `Ernest ${status.version} is ready`, downloading: `Downloading Ernest ${status.version}`,
    error: 'Update didn’t finish', current: 'Ernest is up to date', checking: 'Checking for updates…',
  }[state]
  return <section className="update-pop panel" aria-label="Ernest updates" data-hidden={hidden} inert={hidden}>
    <div className="update-heading">
      <Mark state={state} progress={status.progress} />
      <div><div className="update-title" role="status">{title}</div>
        {ready && <div className="update-subtitle">Restart takes about 5 seconds</div>}
        {download && <div className="update-subtitle" role="progressbar" aria-label="Download progress" aria-valuenow={percent}>{percent}%</div>}
        {failed && <div className="update-subtitle">You’re still on {version}. Nothing you wrote was touched.</div>}
      </div>
      {!['checking', 'downloading'].includes(state) && <button className="icon-button update-close" aria-label="Dismiss update notice" onClick={dismiss}><Icon name="close" size={14} /></button>}
    </div>
    {ready && (fixed.length > 0 || also.length > 0) && <div className="update-notes">
      {fixed.length > 0 && <><div className="update-label">From your feedback</div>
        {fixed.map((text, index) => {
          const note = feedback.find(note => feedbackKey(note.text) === feedbackKey(text))
          const line = <><Icon name="flag" size={14} /><span>{text}</span>{note && <Icon name="arrow" size={12} />}</>
          return note ? <button className="update-feedback-line" key={index} onClick={() => openFeedback(note.id)}>{line}</button>
            : <div className="update-feedback-line" key={index}>{line}</div>
        })}</>}
      {also.length > 0 && <><div className="update-label">{fixed.length ? 'Also' : 'In this update'}</div>
        <ul className="update-also">{also.map((text, i) => <li key={i}>{text}</li>)}</ul></>}
    </div>}
    {failed && expanded && <p className="update-detail" role="alert">{status.message}</p>}
    {ready && <div className="update-actions"><button onClick={dismiss}>Later</button>
      <button className="filled" onClick={() => send('installUpdate')}>Restart</button></div>}
    {failed && <div className="update-actions"><button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Details</button>
      <button className="filled" onClick={() => send('retryUpdate')}>Try again</button></div>}
  </section>
}

export function ConnectUpdates({ status, dismiss, send }) {
  const [choice, choose] = useState(status.cliAvailable ? 'cli' : 'token')
  return <div className="veil update-connect" onKeyDown={event => { if (event.key === 'Escape') dismiss() }}>
    <section className="panel update-sheet" role="dialog" aria-modal="true" aria-label="Get Ernest updates">
      <Mark /><h2>Get Ernest updates</h2>
      <p>Updates come from your private GitHub repo. Connect once, and Ernest checks for them on its own.</p>
      <fieldset><legend className="visually-hidden">Connection method</legend>
        {[['cli', 'Use GitHub CLI', status.cliAvailable ? 'Signed in' : 'Sign in using gh auth login', 'code'],
          ['token', 'Paste a token', 'Read-only, kept in your Keychain', 'lock']].map(([id, name, detail, icon]) => <label key={id}>
          <Icon name={icon} size={17} /><span><strong>{name}</strong><small>{detail}</small></span>
          <input type="radio" name="update-connection" checked={id === choice} onChange={() => choose(id)} />
        </label>)}
      </fieldset>
      {status.message && <p role="alert">{status.message}</p>}
      <div className="update-actions"><button autoFocus onClick={dismiss}>Not now</button>
        <button className="filled" onClick={() => send(choice === 'cli' ? 'configureUpdateCLI' : 'configureUpdates')}>Connect</button></div>
    </section>
  </div>
}

export function Updating({ version }) {
  return <section className="update-restart" role="status"><UpdateLogo size={84} state="installing" />
    <h2>Updating to {version}</h2><p>Your tabs will reopen where you left off.</p></section>
}

export function WhatsNew({ release, version, animate, onSettled, feedback }) {
  useEffect(() => {
    if (animate) {
      const timer = setTimeout(onSettled, 600)
      return () => { clearTimeout(timer); onSettled() }
    }
  }, [animate])
  const { feedback: fixed, also } = releaseNotes(release?.notes)
  const date = release?.publishedAt && new Date(release.publishedAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
  return <article className="whats-new">
    <UpdateLogo size={36} state={animate ? 'updated' : undefined} />
    <div className="whats-new-version">Version {release?.version ?? version}{date && ' · ' + date}</div>
    <h1>What’s new</h1>
    {fixed.length > 0 && <><h2>From your feedback</h2>{fixed.map((text, index) => {
      const note = feedback.find(note => feedbackKey(note.text) === feedbackKey(text))
      return <div className="shipped-card" key={index}>
        <div><Icon name="flag" size={14} />{note ? 'You noted · ' + new Date(note.date).toLocaleDateString() : 'Feedback'}<Shipped /></div>
        <blockquote>{text}</blockquote>
      </div>
    })}</>}
    {also.length > 0 && <><h2>{fixed.length ? 'Also' : 'In this update'}</h2><ul>{also.map((text, i) => <li key={i}>{text}</li>)}</ul></>}
    {!fixed.length && !also.length && <p>No release notes are available for this build.</p>}
  </article>
}
