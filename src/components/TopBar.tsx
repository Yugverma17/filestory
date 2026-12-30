import { useState, type FormEvent } from 'react'
import { PRODUCT } from '../copy.ts'
import { filingLink } from '../hooks.ts'
import type { Filing } from '../types.ts'
import { Icon } from './Icon.tsx'
import { SectionNav } from './SectionNav.tsx'

export function TopBar({ filings }: { filings: Filing[] }) {
  const [text, setText] = useState('')
  const [notFound, setNotFound] = useState(false)

  function findFiling(event: FormEvent) {
    event.preventDefault()
    const wanted = text.trim().toLowerCase()
    if (!wanted) return
    const match = filings.find((f) => f.id.toLowerCase() === wanted)
    setNotFound(!match)
    if (match) window.location.hash = filingLink(match.id)
  }

  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <p className="brand">
          <span className="brand-name">{PRODUCT.name}</span>
          <span className="brand-line">{PRODUCT.tagline}</span>
        </p>
        <SectionNav />
        <form className="find" role="search" onSubmit={findFiling}>
          <Icon name="search" />
          <input
            type="search"
            value={text}
            placeholder="Find a filing ID"
            aria-label="Find a filing ID"
            aria-describedby="find-result"
            onChange={(event) => {
              setText(event.target.value)
              setNotFound(false)
            }}
          />
          <span id="find-result" className="find-result" role="status">
            {notFound && 'No filing with this ID.'}
          </span>
        </form>
      </div>
    </header>
  )
}
