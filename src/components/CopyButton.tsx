import { useState } from 'react'
import { Icon } from './Icon.tsx'

interface CopyButtonProps {
  label: string
  done: string
  text: () => string
}

export function CopyButton({ label, done, text }: CopyButtonProps) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text())
      setResult('copied')
    } catch {
      // some browsers only allow this on https
      setResult('failed')
    }
    setTimeout(() => setResult(null), 2000)
  }
  const message = result === 'copied' ? done : result === 'failed' ? 'Couldn’t copy' : null
  return (
    <>
      <button type="button" className="button" onClick={copy}>
        <Icon name={result === 'copied' ? 'check' : 'copy'} />
        {message ?? label}
      </button>
      {/* outside the button, because a live region inside it takes the button's name away */}
      <span className="sr-only" role="status">
        {message}
      </span>
    </>
  )
}
