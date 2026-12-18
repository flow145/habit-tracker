import ReconnectingWebSocket from 'reconnecting-websocket'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client/with-schemas'
import { z } from 'zod'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createStore } from 'zustand/vanilla'

import type { HabitStore, PersistenceStatus } from '~/shared/api'

/** `error` means the local load failed, so sync never started. */
export type SyncStatus = 'connecting' | 'connected' | 'offline' | 'error'

export interface SyncUsers {
  /** Last User the server confirmed on this device. */
  rememberedUserId: string | null
  /** User the server confirmed since the app launched. */
  confirmedUserId: string | null
}

export interface SyncAuth {
  getUsers: () => SyncUsers
  subscribe: (listener: () => void) => () => void
  recheckSession: () => void
}

export interface SyncPersistence {
  getStatus: () => PersistenceStatus
  subscribe: (listener: () => void) => () => void
}

export interface SyncDependencies {
  store: HabitStore
  serverUrl: string
  auth: SyncAuth
  persistence: SyncPersistence
  /** Fixed delay in ms before each reconnect. Defaults to the socket library's growing backoff. */
  reconnectDelay?: number
}

export type Sync = ReturnType<typeof createSync>

const POLICY_VIOLATION = 1008

const lastSyncSchema = z.object({ userId: z.string(), time: z.number() })
const persistedStateSchema = z.object({ lastSync: lastSyncSchema.nullable() })

type LastSync = z.infer<typeof lastSyncSchema>

interface SyncState {
  status: SyncStatus
  lastSync: LastSync | null
}

const createSyncState = () =>
  createStore<SyncState>()(
    persist((): SyncState => ({ status: 'connecting', lastSync: null }), {
      name: 'lastSync',
      storage: createJSONStorage(() => localStorage),
      partialize: ({ lastSync }) => ({ lastSync }),
      merge: (persistedState, currentState) => {
        const result = persistedStateSchema.safeParse(persistedState)
        return result.success ? { ...currentState, ...result.data } : currentState
      },
    }),
  )

const getSyncUrl = (serverUrl: string, userId: string) => {
  const url = new URL(`/sync/${userId}`, serverUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

/**
 * Syncs the habit store with the confirmed User's remote copy after a successful local load.
 * The socket reconnects with backoff, including after the server refuses it, until the
 * confirmed User is gone or `start`'s returned stop function is called.
 */
export const createSync = ({
  store,
  serverUrl,
  auth,
  persistence,
  reconnectDelay,
}: SyncDependencies) => {
  const state = createSyncState()
  const reconnectOptions =
    reconnectDelay === undefined
      ? undefined
      : { minReconnectionDelay: reconnectDelay, maxReconnectionDelay: reconnectDelay }

  let isConnected = false
  let connection: { userId: string; close: () => void } | null = null

  const setState = (partial: Partial<SyncState>) => {
    try {
      state.setState(partial)
    } catch (error) {
      console.error(error)
    }
  }

  const updateStatus = () => {
    let status: SyncStatus = isConnected ? 'connected' : 'connecting'
    if (!navigator.onLine) status = 'offline'
    if (persistence.getStatus() === 'failed') status = 'error'

    if (status !== state.getState().status) setState({ status })
  }

  const setConnected = (connected: boolean) => {
    isConnected = connected
    updateStatus()
  }

  const createHabitSynchronizer = (
    webSocket: ReconnectingWebSocket,
    onSend: () => void,
    onReceive: () => void,
  ) => createWsSynchronizer(store, webSocket as unknown as WebSocket, undefined, onSend, onReceive)

  const connect = (userId: string) => {
    const recordSync = () => setState({ lastSync: { userId, time: Date.now() } })
    // A received message proves an exchange with the server. A send counts only once the
    // server has accepted the connection; if it's lost, the reconnect pushes it again.
    const handleSend = () => {
      if (isConnected) recordSync()
    }

    const webSocket = new ReconnectingWebSocket(getSyncUrl(serverUrl, userId), [], reconnectOptions)
    let synchronizer: Awaited<ReturnType<typeof createHabitSynchronizer>> | undefined
    let closed = false

    // The socket opens before the server authorizes it, so the connection counts as on
    // only after a round trip with the server succeeds while the socket is still open.
    const exchangeChanges = async (exchange: () => Promise<unknown>) => {
      try {
        await exchange()
        if (!closed && webSocket.readyState === webSocket.OPEN) setConnected(true)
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
        if (closed) {
          created.destroy()
          return
        }
        synchronizer = created
        exchangeChanges(() => created.startSync())
      }, console.error)
    }

    const handleClose = ({ code }: { code: number }) => {
      setConnected(false)
      if (code === POLICY_VIOLATION) auth.recheckSession()
    }

    webSocket.addEventListener('open', handleOpen)
    webSocket.addEventListener('close', handleClose)

    const close = () => {
      closed = true
      webSocket.removeEventListener('open', handleOpen)
      webSocket.removeEventListener('close', handleClose)
      webSocket.close()
      synchronizer?.destroy()
      setConnected(false)
    }

    return { userId, close }
  }

  // Tied to the remembered User because it changes only on the server's answer. The
  // confirmed User is unknown after every launch, so it can't tell a sign-out apart.
  const forgetOtherUsersLastSync = () => {
    const { lastSync } = state.getState()
    if (lastSync && lastSync.userId !== auth.getUsers().rememberedUserId)
      setState({ lastSync: null })
  }

  const update = () => {
    forgetOtherUsersLastSync()

    const userId = persistence.getStatus() === 'loaded' ? auth.getUsers().confirmedUserId : null

    if (userId !== (connection?.userId ?? null)) {
      connection?.close()
      connection = userId ? connect(userId) : null
    }

    updateStatus()
  }

  const start = () => {
    const unsubscribeAuth = auth.subscribe(update)
    const unsubscribePersistence = persistence.subscribe(update)
    window.addEventListener('online', updateStatus)
    window.addEventListener('offline', updateStatus)
    update()

    return () => {
      unsubscribeAuth()
      unsubscribePersistence()
      window.removeEventListener('online', updateStatus)
      window.removeEventListener('offline', updateStatus)
      connection?.close()
      connection = null
    }
  }

  return {
    start,
    getStatus: () => state.getState().status,
    getLastSyncTime: () => state.getState().lastSync?.time ?? null,
    subscribe: (listener: () => void) => state.subscribe(listener),
  }
}
