import { useLayoutEffect, useRef } from 'react'
import { createDropdown } from './dropdown.js'

export function Dropdown({ label, options, value, change, placeholder, align }) {
  const host = useRef(null)
  const dropdown = useRef(null)
  const onChange = useRef(change)
  onChange.current = change
  useLayoutEffect(() => {
    const picker = createDropdown(label, next => onChange.current(next), { placeholder, align })
    dropdown.current = picker
    host.current.append(picker.element)
    return () => { picker.destroy(); picker.element.remove() }
  }, [label, placeholder, align])
  useLayoutEffect(() => { dropdown.current.set(options, value) }, [label, placeholder, align, options, value])
  return <div ref={host} />
}
