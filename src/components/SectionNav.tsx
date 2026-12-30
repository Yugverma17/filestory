import { useEffect, useState } from 'react'
import { Icon, type IconName } from './Icon.tsx'

const NAV: { id: string; name: string; icon: IconName }[] = [
  { id: 'main', name: 'Overview', icon: 'page' },
  { id: 'financials', name: 'Figures', icon: 'bars' },
  { id: 'timeline', name: 'Timeline', icon: 'clock' },
  { id: 'data-notes', name: 'Data notes', icon: 'note' },
  { id: 'register', name: 'Filings', icon: 'list' },
]

// the last section whose heading has passed the upper part of the screen
function currentSection(): string {
  const line = window.innerHeight * 0.35
  const passed = NAV.filter(({ id }) => {
    const section = document.getElementById(id)
    return section && section.getBoundingClientRect().top <= line
  })
  return passed.at(-1)?.id ?? NAV[0].id
}

// sits in the top bar on a wide screen, and along the bottom on a phone where a thumb can reach it
export function SectionNav() {
  const [current, setCurrent] = useState(NAV[0].id)

  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setCurrent(currentSection()))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return (
    <nav className="sections" aria-label="Sections">
      <ul>
        {NAV.map(({ id, name, icon }) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === current ? 'true' : undefined}>
              <Icon name={icon} size={20} />
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
