import { useSyncExternalStore } from 'react'

import { Day } from './Day'

const CHECK_INTERVAL = 60_000

let currentDay = new Day()
const listeners = new Set<() => void>()
let stopTicking: (() => void) | null = null

const refresh = () => {
  const next = new Day()
  if (next.value === currentDay.value) return false
  currentDay = next
  return true
}

const updateIfDayChanged = () => {
  if (!refresh()) return
  for (const listener of listeners) listener()
}

const startTicking = () => {
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') updateIfDayChanged()
  }

  const intervalId = window.setInterval(updateIfDayChanged, CHECK_INTERVAL)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  return () => {
    window.clearInterval(intervalId)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  if (!stopTicking) {
    stopTicking = startTicking()
    updateIfDayChanged()
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    stopTicking?.()
    stopTicking = null
  }
}

const getSnapshot = () => {
  // Nothing ticks without subscribers, so the cached Day may be stale.
  if (listeners.size === 0) refresh()
  return currentDay
}

/** Today's local Day. All callers share one clock, so they switch to a new Day together. */
export const useCurrentDay = (): Day => useSyncExternalStore(subscribe, getSnapshot)
