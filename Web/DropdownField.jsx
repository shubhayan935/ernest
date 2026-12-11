import { useLayoutEffect, useRef } from 'react'
import { createDropdown } from './dropdown.js'

export function Dropdown({ label, options, value, change }) {
  const host = useRef(null)
  const dropdown = useRef(null)
  const onChange = useRef(change)
  onChange.current = change
  useLayoutEffect(() => {
    const picker = createDropdown(label, next => onChange.current(next))
    dropdown.current = picker
    host.current.append(picker.element)
    return () => { picker.destroy(); picker.element.remove() }
  }, [label])
  useLayoutEffect(() => { dropdown.current.set(options, value) }, [label, options, value])
  return <div ref={host} />
}
