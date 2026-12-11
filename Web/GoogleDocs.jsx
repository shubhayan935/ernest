import React from 'react'

export function GoogleDocsLogo({ size = 16 }) {
  return <svg className="google-docs-logo" width={size * 64 / 88} height={size} viewBox="0 0 64 88" aria-hidden="true">
    <path fill="#3086F6" d="M58 88H6c-3.3 0-6-2.7-6-6V6c0-3.3 2.7-6 6-6h36l22 22v60c0 3.3-2.7 6-6 6z" />
    <path fill="#0C67D6" d="M42 0l22 22H42V0z" />
    <path fill="#FDFFFF" d="M50 39H14v-5h36v5zm0 7H14v5h36v-5zM40 58H14v5h26v-5z" />
  </svg>
}
