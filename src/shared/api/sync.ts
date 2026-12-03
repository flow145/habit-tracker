import { useSyncExternalStore } from 'react'
import ReconnectingWebSocket from 'reconnecting-websocket'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client/with-schemas'

import { usePersistenceStatus } from './persistence'
import { store } from './store'

/** `paused` means the local load failed, so sync never started. */
export type SyncStatus = 'connecting' | 'on' | 'offline' | 'paused'

export interface SyncOptions {
  /** Called when the server refuses the connection, e.g. because the Session has ended. */
  onRejected: () => void
}

const POLICY_VIOLATION = 1008

let syncedUserId: string | null = null
let stopCurrentSync: (() => void) | null = null
let isConnected = false

const connectionListeners = new Set<() => void>()

const setConnected = (next: boolean) => {
  if (isConnected === next) return
  isConnected = next
  for (const listener of connectionListeners) listener()
}

const getSyncUrl = (userId: string) => {
  const url = new URL(`/sync/${userId}`, import.meta.env.VITE_BACKEND_URL)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

const createHabitSynchronizer = (webSocket: ReconnectingWebSocket) =>
  createWsSynchronizer(store, webSocket as unknown as WebSocket)

/**
 * Syncs the habit store with the User's remote copy. The socket reconnects with backoff,
 * including after the server refuses it, until `stopSync` is called.
 */
export const startSync = (userId: string, { onRejected }: SyncOptions) => {
  if (userId === syncedUserId) return
  stopSync()
  syncedUserId = userId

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
    createHabitSynchronizer(webSocket).then((created) => {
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

  if (persistenceStatus === 'failed') return 'paused'
  if (!isOnline) return 'offline'
  return connected ? 'on' : 'connecting'
}
