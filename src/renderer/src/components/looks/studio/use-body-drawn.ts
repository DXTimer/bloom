import { useEffect, useState } from 'react'

// As long as the slide in studio.css.
const SLIDE_MS = 260

/** False once the panel rests folded: then nothing of it is drawn or runs. */
export function useBodyDrawn(folded: boolean): boolean {
  const [resting, setResting] = useState(folded)
  useEffect(() => {
    if (!folded) {
      setResting(false)
      return
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(() => setResting(true), still ? 0 : SLIDE_MS)
    return () => clearTimeout(timer)
  }, [folded])
  return !folded || !resting
}
