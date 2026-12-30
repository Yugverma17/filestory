import type { PointerEvent } from 'react'

const CLOSE_AFTER = 90

// on a phone the drawer can be pulled down to close it. there is always a close button too
export function SheetGrip() {
  function onPointerDown(down: PointerEvent<HTMLDivElement>) {
    const grip = down.currentTarget
    const sheet = grip.closest('dialog')
    if (!sheet) return
    let pulled = 0
    grip.setPointerCapture(down.pointerId)
    sheet.style.transition = 'none'

    const move = (event: globalThis.PointerEvent) => {
      pulled = Math.max(0, event.clientY - down.clientY)
      sheet.style.transform = `translateY(${pulled}px)`
    }
    const end = () => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', end)
      grip.removeEventListener('pointercancel', end)
      sheet.style.transition = ''
      sheet.style.transform = ''
      if (pulled > CLOSE_AFTER) sheet.close()
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', end)
    grip.addEventListener('pointercancel', end)
  }
  return <div className="sheet-grip" aria-hidden="true" onPointerDown={onPointerDown} />
}
