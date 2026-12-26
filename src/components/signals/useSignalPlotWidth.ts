import { useLayoutEffect, useRef, useState } from 'react'

/** Match SVG units to CSS pixels so chart text and line weights stay legible. */
export function useSignalPlotWidth(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (!enabled || !ref.current) return
    const resize = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setWidth(Math.floor(entry.contentRect.width))
    })
    resize.observe(ref.current)
    return () => resize.disconnect()
  }, [enabled])
  return { ref, width }
}
