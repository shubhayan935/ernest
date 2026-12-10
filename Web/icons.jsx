import { RuneIcon } from 'runeicons-react'

const icons = {
  sidebar: 'layouts-panel-left', search: 'tools-search', page: 'documents-file',
  plus: 'indicators-plus', close: 'indicators-x', trash: 'tools-trash',
  flag: 'tools-flag', cloud: 'nature-cloud', arrow: 'arrows-chevron-right',
  down: 'arrows-chevron-down', canvas: 'layouts-grid-2x2', layout: 'layouts-columns-3',
  expand: 'arrows-arrow-up-right', comment: 'messaging-message-square', link: 'code-link',
  check: 'indicators-check', list: 'documents-clipboard-list', code: 'code-code',
  image: 'documents-file-image', moon: 'nature-moon', back: 'arrows-arrow-left',
  folder: 'documents-folder', checkbox: 'indicators-square-check',
}

export function Icon({ name, size = 16 }) {
  return <span className="icon" style={{ width: size, height: size }} aria-hidden="true">
    <RuneIcon name={icons[name] ?? icons.page} type="normal" size={size} />
  </span>
}
