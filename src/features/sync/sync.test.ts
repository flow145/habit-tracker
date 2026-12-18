import { once } from 'node:events'
import type { AddressInfo } from 'node:net'

import { createWsServer } from 'tinybase/synchronizers/synchronizer-ws-server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebSocketServer } from 'ws'

import { createHabitStore, type PersistenceStatus } from '~/shared/api'

import { createSync, type Sync, type SyncUsers } from './sync'

// Mirrors the backend: a TinyBase server that refuses unauthorized sockets with 1008.
const startServer = async () => {
  const webSocketServer = new WebSocketServer({ port: 0 })
  await once(webSocketServer, 'listening')

  const connectedPaths: string[] = []
  let isAuthorized = true

  webSocketServer.on('connection', (_webSocket, request) => connectedPaths.push(request.url ?? ''))
  const wsServer = createWsServer(webSocketServer, {
    authorize: () => (isAuthorized ? {} : undefined),
  })

  const { port } = webSocketServer.address() as AddressInfo

  return {
    url: `http://localhost:${port}`,
    connectedPaths,
    getOpenSocketCount: () => webSocketServer.clients.size,
    setAuthorized: (authorized: boolean) => {
      isAuthorized = authorized
    },
    destroy: async () => {
      await wsServer.destroy()
      webSocketServer.close()
    },
  }
}

const createSource = <T>(initial: T) => {
  let value = initial
  const listeners = new Set<() => void>()

  return {
    get: () => value,
    set: (next: T) => {
      value = next
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

const signedIn = (userId: string): SyncUsers => ({
  rememberedUserId: userId,
  confirmedUserId: userId,
})

let server: Awaited<ReturnType<typeof startServer>>
const stops: (() => void)[] = []

const setup = async ({
  users = signedIn('u1'),
  persistenceStatus = 'loaded',
}: {
  users?: SyncUsers
  persistenceStatus?: PersistenceStatus
} = {}) => {
  server ??= await startServer()
  const authUsers = createSource(users)
  const persistence = createSource(persistenceStatus)
  const recheckSession = vi.fn()

  const sync = createSync({
    store: createHabitStore().store,
    serverUrl: server.url,
    auth: { getUsers: authUsers.get, subscribe: authUsers.subscribe, recheckSession },
    persistence: { getStatus: persistence.get, subscribe: persistence.subscribe },
    reconnectDelay: 10,
  })

  return { sync, authUsers, persistence, recheckSession }
}

const start = (sync: Sync) => {
  stops.push(sync.start())
}

const stop = () => stops.pop()?.()

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

afterEach(async () => {
  while (stops.length > 0) stop()
  await server?.destroy()
  server = undefined as never
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('starting sync', () => {
  it('waits for the local load to succeed', async () => {
    const { sync, persistence } = await setup({ persistenceStatus: 'loading' })
    start(sync)
    await delay(50)
    expect(server.connectedPaths).toEqual([])

    persistence.set('loaded')

    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))
    expect(server.connectedPaths).toEqual(['/sync/u1'])
  })

  it('waits for the server to confirm the User', async () => {
    const { sync, authUsers } = await setup({
      users: { rememberedUserId: 'u1', confirmedUserId: null },
    })
    start(sync)
    await delay(50)
    expect(server.connectedPaths).toEqual([])

    authUsers.set(signedIn('u1'))

    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))
  })

  it('never connects when the local load failed', async () => {
    const { sync } = await setup({ persistenceStatus: 'failed' })
    start(sync)
    await delay(50)

    expect(server.connectedPaths).toEqual([])
    expect(sync.getStatus()).toBe('error')
  })
})

describe('Sync status', () => {
  it('is connecting until the server accepts the connection', async () => {
    const { sync } = await setup()
    start(sync)

    expect(sync.getStatus()).toBe('connecting')
    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))
  })

  it('is offline while the browser is offline', async () => {
    const { sync } = await setup()
    start(sync)
    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.dispatchEvent(new Event('offline'))
    expect(sync.getStatus()).toBe('offline')

    vi.restoreAllMocks()
    window.dispatchEvent(new Event('online'))
    expect(sync.getStatus()).toBe('connected')
  })
})

describe('last sync', () => {
  it('records the time of an exchange with the server', async () => {
    const { sync } = await setup()
    expect(sync.getLastSyncTime()).toBeNull()

    start(sync)

    await vi.waitFor(() => expect(sync.getLastSyncTime()).not.toBeNull())
  })

  it('is kept across launches before the server confirms the User', async () => {
    const first = await setup()
    start(first.sync)
    await vi.waitFor(() => expect(first.sync.getLastSyncTime()).not.toBeNull())
    stop()
    const lastSyncTime = first.sync.getLastSyncTime()

    const second = await setup({ users: { rememberedUserId: 'u1', confirmedUserId: null } })
    start(second.sync)

    expect(second.sync.getLastSyncTime()).toBe(lastSyncTime)
  })

  it('is cleared when the server confirms a sign-out', async () => {
    const { sync, authUsers } = await setup()
    start(sync)
    await vi.waitFor(() => expect(sync.getLastSyncTime()).not.toBeNull())

    authUsers.set({ rememberedUserId: null, confirmedUserId: null })

    expect(sync.getLastSyncTime()).toBeNull()
  })

  it('is cleared when it belongs to another User', async () => {
    const first = await setup()
    start(first.sync)
    await vi.waitFor(() => expect(first.sync.getLastSyncTime()).not.toBeNull())
    stop()

    const second = await setup({ users: { rememberedUserId: 'u2', confirmedUserId: null } })
    start(second.sync)

    expect(second.sync.getLastSyncTime()).toBeNull()
  })
})

describe('refused connection', () => {
  it('rechecks the Session and keeps reconnecting until accepted', async () => {
    const { sync, recheckSession } = await setup()
    server.setAuthorized(false)
    start(sync)

    await vi.waitFor(() => expect(server.connectedPaths.length).toBeGreaterThanOrEqual(2))
    expect(recheckSession).toHaveBeenCalled()
    expect(sync.getStatus()).toBe('connecting')

    server.setAuthorized(true)

    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))
  })

  it('stops reconnecting once the server confirms the Session ended', async () => {
    const { sync, authUsers, recheckSession } = await setup()
    server.setAuthorized(false)
    start(sync)
    await vi.waitFor(() => expect(recheckSession).toHaveBeenCalled())

    authUsers.set({ rememberedUserId: null, confirmedUserId: null })
    const connectionCount = server.connectedPaths.length
    await delay(100)

    expect(server.connectedPaths.length).toBe(connectionCount)
    expect(server.getOpenSocketCount()).toBe(0)
  })
})

describe('switching Users', () => {
  it("closes the previous User's connection and connects as the new User", async () => {
    const { sync, authUsers } = await setup()
    start(sync)
    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))

    authUsers.set(signedIn('u2'))

    await vi.waitFor(() => expect(sync.getStatus()).toBe('connected'))
    await vi.waitFor(() => expect(server.getOpenSocketCount()).toBe(1))
    expect(server.connectedPaths).toEqual(['/sync/u1', '/sync/u2'])
  })
})
