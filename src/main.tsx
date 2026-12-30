import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/source-serif-4/400.css'
import '@fontsource/source-serif-4/600.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/ibm-plex-mono/500.css'
import './styles/tokens.css'
import './styles/app.css'
import App from './App.tsx'
import { LoadError } from './components/LoadError.tsx'
import filings from './data/filings.json?raw'

async function loadText(): Promise<string> {
  // this whole block is removed from the real build
  if (import.meta.env.DEV || import.meta.env.MODE === 'fixtures') {
    const name = new URLSearchParams(window.location.search).get('fixture')
    if (name) return (await import('./dev/fixtures.ts')).loadFixture(name)
  }
  return filings
}

// waits for the main fonts, so the lines don't wrap again when each one arrives. after two
// seconds the page is drawn anyway. A and ₹ are in different font files, so it asks for both
const MAIN_FONTS = ['400 1em "Source Serif 4"', '600 1em "Source Serif 4"', '400 1em Inter', '500 1em Inter', '600 1em Inter']

function mainFonts(): Promise<unknown> {
  const loading = Promise.allSettled(MAIN_FONTS.map((font) => document.fonts.load(font, 'A₹')))
  const longEnough = new Promise((resolve) => setTimeout(resolve, 2000))
  return Promise.race([loading, longEnough])
}

const root = createRoot(document.getElementById('root')!)

Promise.all([loadText(), mainFonts()]).then(
  ([text]) =>
    root.render(
      <StrictMode>
        <App text={text} />
      </StrictMode>,
    ),
  (error: Error) => root.render(<LoadError message={error.message} />),
)
