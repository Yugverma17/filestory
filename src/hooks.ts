import { useEffect, useState, useSyncExternalStore } from 'react'

const NARROW = '(max-width: 639px)'

function watchNarrow(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function useIsNarrow(): boolean {
  return useSyncExternalStore(watchNarrow, () => window.matchMedia(NARROW).matches)
}

// the drawer is driven by the address bar, so an open filing can be shared as a link
export type FilingTab = 'overview' | 'source' | 'trail'

export type DrawerTarget = {
  kind: 'filing' | 'compare' | 'year'
  key: string
  tab: FilingTab
} | null

export function filingLink(id: string, tab: FilingTab = 'overview'): string {
  const link = `#filing/${encodeURIComponent(id)}`
  return tab === 'overview' ? link : `${link}/${tab}`
}

export function compareLink(financialYear: string): string {
  return `#compare/${financialYear}`
}

export function yearLink(financialYear: string): string {
  return `#year/${financialYear}`
}

export function readHash(hash: string): DrawerTarget {
  const match = /^#(filing|compare|year)\/([^/]+)(?:\/(source|trail))?$/.exec(hash)
  if (!match) return null
  const [, kind, key, tab = 'overview'] = match
  try {
    return {
      kind: kind as 'filing' | 'compare' | 'year',
      key: decodeURIComponent(key),
      tab: tab as FilingTab,
    }
  } catch {
    return null
  }
}

export function useDrawerTarget(): [DrawerTarget, () => void] {
  const [target, setTarget] = useState(() => readHash(window.location.hash))
  useEffect(() => {
    const update = () => setTarget(readHash(window.location.hash))
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  const close = () => {
    if (!readHash(window.location.hash)) return
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    setTarget(null)
  }
  return [target, close]
}

const SETTLE_MS = 3000

// the browser looks for #data-notes before the page has been drawn, so a link opened in a
// new tab has to be followed again. the charts arrive later and push the sections down
export function useSectionLink() {
  useEffect(() => {
    const { hash } = window.location
    const section = hash && !readHash(hash) ? document.getElementById(hash.slice(1)) : null
    if (!section) return
    const go = () => section.scrollIntoView?.({ behavior: 'instant' })
    const observer = new ResizeObserver(go)
    // stops as soon as the reader does anything, so it never pulls them back
    const moves = ['wheel', 'touchstart', 'keydown', 'pointerdown', 'hashchange']
    const stop = () => {
      observer.disconnect()
      window.clearTimeout(timer)
      for (const name of moves) window.removeEventListener(name, stop)
    }
    const timer = window.setTimeout(stop, SETTLE_MS)
    for (const name of moves) window.addEventListener(name, stop, { passive: true })
    go()
    observer.observe(document.body)
    return stop
  }, [])
}
