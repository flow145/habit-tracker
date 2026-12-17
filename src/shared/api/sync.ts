import { useSyncExternalStore } from 'react'
import ReconnectingWebSocket from 'reconnecting-websocket'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client/with-schemas'
import { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import { usePersistenceStatus } from './persistence'
import { store } from './store'

/** `error` means the local load failed, so sync never started. */
export type SyncStatus = 'connecting' | 'connected' | 'offline' | 'error'

export interface SyncOptions {
  /** Called when the server refuses the connection, e.g. because the Session has ended. */
  onRejected: () => void
}

const lastSyncSchema = z.object({ userId: z.string(), time: z.number() })
const persistedSyncSchema = z.object({ lastSync: lastSyncSchema.nullable() })

type LastSync = z.infer<typeof lastSyncSchema>

interface SyncStore {
  isConnected: boolean
  lastSync: LastSync | null
}

const POLICY_VIOLATION = 1008

let syncedUserId: string | null = null
let stopCurrentSync: (() => void) | null = null

const useSyncStore = create<SyncStore>()(
  persist((): SyncStore => ({ isConnected: false, lastSync: null }), {
    name: 'lastSync',
    storage: createJSONStorage(() => localStorage),
    partialize: ({ lastSync }) => ({ lastSync }),
    merge: (persistedState, currentState) => {
      const result = persistedSyncSchema.safeParse(persistedState)
      return result.success ? { ...currentState, ...result.data } : currentState
    },
  }),
)

const updateSyncStore = (state: Partial<SyncStore>) => {
  try {
    useSyncStore.setState(state)
  } catch (error) {
    console.error(error)
  }
}

const setConnected = (isConnected: boolean) => {
  if (useSyncStore.getState().isConnected === isConnected) return
  updateSyncStore({ isConnected })
}

const setLastSync = (lastSync: LastSync | null) => updateSyncStore({ lastSync })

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
  const { lastSync } = useSyncStore.getState()
  if (lastSync && lastSync.userId !== userId) clearLastSync()

  const recordSync = () => setLastSync({ userId, time: Date.now() })
  // A received message proves an exchange with the server. A send counts only once the
  // server has accepted the connection; if it's lost, the reconnect pushes it again.
  const handleSend = () => {
    if (useSyncStore.getState().isConnected) recordSync()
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
  const connected = useSyncStore(({ isConnected }) => isConnected)

  if (persistenceStatus === 'failed') return 'error'
  if (!isOnline) return 'offline'
  return connected ? 'connected' : 'connecting'
}

export const useLastSyncTime = (): number | null =>
  useSyncStore(({ lastSync }) => lastSync?.time ?? null)
