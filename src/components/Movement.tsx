import type { ReactNode } from 'react'
import { Icon } from './Icon.tsx'

// an arrow and a word. green and red are kept for profits and losses, so a change has no colour
export function Movement({ change, children }: { change: number; children: ReactNode }) {
  const way = change > 0 ? 'up' : change < 0 ? 'down' : 'level'
  return (
    <span className="move">
      <span className="move-way">
        <Icon name={way} size={14} /> {way}
      </span>{' '}
      <span className="move-value">{children}</span>
    </span>
  )
}
