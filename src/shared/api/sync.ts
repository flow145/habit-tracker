import { useSyncExternalStore } from 'react'
import ReconnectingWebSocket from 'reconnecting-websocket'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client/with-schemas'

import { usePersistenceStatus } from './persistence'
import { store } from './store'

/** `error` means the local load failed, so sync never started. */
export type SyncStatus = 'connecting' | 'connected' | 'offline' | 'error'

export interface SyncOptions {
  /** Called when the server refuses the connection, e.g. because the Session has ended. */
  onRejected: () => void
}

interface LastSync {
  userId: string
  time: number
}

const POLICY_VIOLATION = 1008
const LAST_SYNC_KEY = 'lastSync'

let syncedUserId: string | null = null
let stopCurrentSync: (() => void) | null = null
let isConnected = false
let lastSync = readLastSync()

const connectionListeners = new Set<() => void>()
const lastSyncListeners = new Set<() => void>()

function readLastSync(): LastSync | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LAST_SYNC_KEY) ?? 'null')
    if (
      typeof value === 'object' &&
      value !== null &&
      'userId' in value &&
      'time' in value &&
      typeof value.userId === 'string' &&
      typeof value.time === 'number'
    ) {
      return { userId: value.userId, time: value.time }
    }
  } catch (error) {
    console.error(error)
  }
  return null
}

const setConnected = (next: boolean) => {
  if (isConnected === next) return
  isConnected = next
  for (const listener of connectionListeners) listener()
}

const setLastSync = (next: LastSync | null) => {
  lastSync = next
  try {
    if (next) localStorage.setItem(LAST_SYNC_KEY, JSON.stringify(next))
    else localStorage.removeItem(LAST_SYNC_KEY)
  } catch (error) {
    console.error(error)
  }
  for (const listener of lastSyncListeners) listener()
}

export const clearLastSync = () => setLastSync(null)

const getSyncUrl = (userId: string) => {
  const url = new URL(`/sync/${userId}`, import.meta.env.VITE_BACKEND_URL)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

const createHabitSynchronizer = (
  webSocket: ReconnectingWebSocket,
  onSend: () => void,
  onReceive: () => void,
) => createWsSynchronizer(store, webSocket as unknown as WebSocket, undefined, onSend, onReceive)

/**
 * Syncs the habit store with the User's remote copy. The socket reconnects with backoff,
 * including after the server refuses it, until `stopSync` is called.
 */
export const startSync = (userId: string, { onRejected }: SyncOptions) => {
  if (userId === syncedUserId) return
  stopSync()
  syncedUserId = userId
  if (lastSync && lastSync.userId !== userId) clearLastSync()

  const recordSync = () => setLastSync({ userId, time: Date.now() })
  // A received message proves an exchange with the server. A send counts only once the
  // server has accepted the connection; if it's lost, the reconnect pushes it again.
  const handleSend = () => {
    if (isConnected) recordSync()
  }

  const webSocket = new ReconnectingWebSocket(getSyncUrl(userId))
  let synchronizer: Awaited<ReturnType<typeof createHabitSynchronizer>> | undefined
  let stopped = false

  // The socket opens before the server authorizes it, so the connection counts as on
  // only after a round trip with the server succeeds while the socket is still open.
  const exchangeChanges = async (exchange: () => Promise<unknown>) => {
    try {
      await exchange()
      if (!stopped && webSocket.readyState === webSocket.OPEN) setConnected(true)
    } catch (error) {
      console.error(error)
    }
  }

  const handleOpen = () => {
    if (synchronizer) {
      const current = synchronizer
      exchangeChanges(async () => {
        await current.load()
        await current.save()
      })
      return
    }

    // Created on the first open: TinyBase gives up on a socket whose first attempt fails.
    createHabitSynchronizer(webSocket, handleSend, recordSync).then((created) => {
      if (stopped) {
        created.destroy()
        return
      }
      synchronizer = created
      exchangeChanges(() => created.startSync())
    }, console.error)
  }

  const handleClose = ({ code }: { code: number }) => {
    setConnected(false)
    if (code === POLICY_VIOLATION) onRejected()
  }

  webSocket.addEventListener('open', handleOpen)
  webSocket.addEventListener('close', handleClose)

  stopCurrentSync = () => {
    stopped = true
    webSocket.removeEventListener('open', handleOpen)
    webSocket.removeEventListener('close', handleClose)
    webSocket.close()
    synchronizer?.destroy()
    setConnected(false)
  }
}

export const stopSync = () => {
  stopCurrentSync?.()
  stopCurrentSync = null
  syncedUserId = null
}

const subscribeConnection = (listener: () => void) => {
  connectionListeners.add(listener)
  return () => connectionListeners.delete(listener)
}

const subscribeOnline = (listener: () => void) => {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

export const useSyncStatus = (): SyncStatus => {
  const persistenceStatus = usePersistenceStatus()
  const isOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine)
  const connected = useSyncExternalStore(subscribeConnection, () => isConnected)

  if (persistenceStatus === 'failed') return 'error'
  if (!isOnline) return 'offline'
  return connected ? 'connected' : 'connecting'
}

const subscribeLastSync = (listener: () => void) => {
  lastSyncListeners.add(listener)
  return () => lastSyncListeners.delete(listener)
}

export const useLastSyncTime = (): number | null =>
  useSyncExternalStore(subscribeLastSync, () => lastSync?.time ?? null)
