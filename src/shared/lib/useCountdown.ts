import { useEffect, useReducer } from 'react'

const secondsUntil = (until: Date | null) =>
  until ? Math.max(0, Math.ceil((until.getTime() - Date.now()) / 1000)) : 0

export const useCountdown = (until: Date | null): number => {
  const [, tick] = useReducer((count: number) => count + 1, 0)
  // Read the clock while rendering so a new `until` never shows a stale value for a frame.
  const seconds = secondsUntil(until)

  useEffect(() => {
    if (!until || seconds === 0) return
    const msToNextSecond = (until.getTime() - Date.now()) % 1000 || 1000
    const timeoutId = window.setTimeout(tick, msToNextSecond)
    return () => window.clearTimeout(timeoutId)
  }, [until, seconds])

  return seconds
}
