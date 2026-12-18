import { useSyncExternalStore } from 'react'

import { getAuthUsers, recheckSession, subscribeToAuth } from '~/entities/auth'
import { getPersistenceStatus, store, subscribeToPersistenceStatus } from '~/shared/api'

import { createSync } from './sync'

export const sync = createSync({
  store,
  serverUrl: import.meta.env.VITE_BACKEND_URL,
  auth: { getUsers: getAuthUsers, subscribe: subscribeToAuth, recheckSession },
  persistence: { getStatus: getPersistenceStatus, subscribe: subscribeToPersistenceStatus },
})

export const useSyncStatus = () => useSyncExternalStore(sync.subscribe, sync.getStatus)

export const useLastSyncTime = () => useSyncExternalStore(sync.subscribe, sync.getLastSyncTime)
