import { useLayoutEffect, useRef } from 'react'

// interactive-widget=resizes-content covers Chromium. Some browsers resize
// only the visual viewport for the keyboard. Leave browser pinch zoom alone.
export function useVisualViewport() {
  const shell = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => fitVisualViewport(shell.current), [])
  return shell
}

// Dialog portals mount after the parent effect. Bind to their root via a ref.
export function fitVisualViewport(root: HTMLDivElement | null) {
  const viewport = window.visualViewport
  if (!viewport || !root) return
  let frame = 0
  function update() {
    if (!root || !viewport) return
    const keyboard = viewport.scale === 1 && viewport.height < window.innerHeight - 1
    root.style.height = keyboard ? `${viewport.height}px` : ''
    root.style.top = keyboard ? `${viewport.offsetTop}px` : ''
    const field = document.activeElement
    if (field instanceof HTMLElement && root.contains(field) && field.matches('input,textarea,[contenteditable]')) {
      field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }
  update()
  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  return () => {
    cancelAnimationFrame(frame)
    viewport.removeEventListener('resize', schedule)
    viewport.removeEventListener('scroll', schedule)
  }
}
