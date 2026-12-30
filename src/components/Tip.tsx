import { useId, useRef, type ReactNode } from 'react'

interface TipProps {
  children: ReactNode // what you tap
  text: ReactNode // what opens
  label?: string
  className?: string
}

const WIDTH = 272

// a small note that opens on tap or enter. the browser's popover handles esc and outside taps
export function Tip({ children, text, label, className = '' }: TipProps) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)

  function place() {
    if (!button.current || !bubble.current) return
    const box = button.current.getBoundingClientRect()
    const style = bubble.current.style
    const left = Math.min(Math.max(box.left, 12), window.innerWidth - WIDTH - 12)
    const nearBottom = window.innerHeight - box.bottom < 160
    style.left = `${Math.max(left, 12)}px`
    style.top = nearBottom ? 'auto' : `${box.bottom + 6}px`
    style.bottom = nearBottom ? `${window.innerHeight - box.top + 6}px` : 'auto'
    window.addEventListener('scroll', () => bubble.current?.hidePopover(), { once: true })
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`tip ${className}`}
        popoverTarget={id}
        aria-label={label}
        onClick={place}
      >
        {children}
      </button>
      <span ref={bubble} id={id} popover="auto" className="tip-bubble">
        {text}
      </span>
    </>
  )
}
