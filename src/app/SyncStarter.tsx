import { useEffect } from 'react'

import { recheckSession, useConfirmedUserId } from '~/entities/auth'
import { startSync, stopSync, usePersistenceStatus } from '~/shared/api'

/** Syncs after a successful local load while the server-confirmed User is signed in. */
export const SyncStarter = () => {
  const persistenceStatus = usePersistenceStatus()
  const userId = useConfirmedUserId()

  useEffect(() => {
    if (persistenceStatus === 'loaded' && userId) startSync(userId, { onRejected: recheckSession })
    else stopSync()
  }, [persistenceStatus, userId])

  return null
}
