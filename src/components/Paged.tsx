import { useState, type ReactNode } from 'react'

interface PagedProps<T> {
  items: T[]
  size: number
  children: (shown: T[]) => ReactNode
}

// a long list, opened up a page at a time
export function Paged<T>({ items, size, children }: PagedProps<T>) {
  const [limit, setLimit] = useState(size)
  return (
    <>
      {children(items.slice(0, limit))}
      {items.length > limit && (
        <button type="button" className="button show-more" onClick={() => setLimit(limit + size)}>
          Show {Math.min(size, items.length - limit)} more
        </button>
      )}
    </>
  )
}
