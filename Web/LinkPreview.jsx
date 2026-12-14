import React, { useEffect, useLayoutEffect, useState } from 'react'
import { native } from './bridge'
import { linkPreviewPosition } from './editorLinks'
import { GoogleDocsLogo } from './GoogleDocs'
import { isGoogleDocLink } from './googleDocsLinks'
import { names } from './model'

const previews = new Map()

function fetchPreview(href) {
  if (!previews.has(href)) {
    if (previews.size >= 32) previews.delete(previews.keys().next().value)
    const request = native('linkPreview', { href }).catch(() => null).then(preview => {
      if (!preview && previews.get(href) === request) previews.delete(href)
      return preview
    })
    previews.set(href, request)
  }
  return previews.get(href)
}

export function LinkPreview({ link, pageTitle, card, importing, onImport }) {
  const [metadata, setMetadata] = useState(null)
  const { href, page, bounds } = link
  const googleDoc = isGoogleDocLink(href)
  useEffect(() => {
    if (!/^https?:\/\//i.test(href ?? '')) return
    let active = true
    fetchPreview(href).then(preview => { if (active) setMetadata(preview) })
    return () => { active = false }
  }, [href])

  useLayoutEffect(() => {
    const { left, top } = linkPreviewPosition(bounds, card.current, window)
    Object.assign(card.current.style, { left: left + 'px', top: top + 'px' })
  }, [bounds, card, metadata, importing, pageTitle])

  return <div ref={card} className="link-preview" data-interactive={googleDoc ? '' : undefined}>
    {metadata?.image && <img src={metadata.image} alt="" />}
    <div className="link-preview-row">
      <div className="link-preview-text">
        {metadata?.title && <strong>{metadata.title}</strong>}
        <span>{page ? (pageTitle || names(page).at(-1)) : href}</span>
      </div>
      {googleDoc && <button className="doc-link-button" disabled={!!importing}
        aria-label="Import as subpage" data-tooltip={importing ? undefined : 'Import as subpage'}
        onMouseDown={event => event.preventDefault()} onClick={() => onImport(href)}>
        <GoogleDocsLogo size={14} />{importing === href && <span>Importing…</span>}
      </button>}
    </div>
  </div>
}
