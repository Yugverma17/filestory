import { useState, type ReactNode } from 'react'

interface CollapseProps {
  open: boolean
  id?: string
  children: () => ReactNode
}

// slides open and shut. the content is only built the first time it is opened,
// and once closed it can't be tabbed to or read out
export function Collapse({ open, id, children }: CollapseProps) {
  const [seen, setSeen] = useState(open)
  if (open && !seen) setSeen(true)
  return (
    <div id={id} className="collapse" data-open={open} inert={!open}>
      <div>{seen && children()}</div>
    </div>
  )
}
