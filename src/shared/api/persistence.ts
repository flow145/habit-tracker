import { useSyncExternalStore } from 'react'
import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'

import { isErrorNamed } from '~/shared/lib'

import { store } from './store'

/** `failed` keeps the app usable with in-memory data that is not persisted. */
export type PersistenceStatus = 'loading' | 'loaded' | 'failed'

export interface PersistenceErrorHandlers {
  onLoadError: (error: unknown) => void
  onSaveError: (error: unknown) => void
}

// Values of TinyBase's Status const enum, which can't be imported under isolated modules.
const PERSISTER_IDLE = 0
const PERSISTER_SAVING = 2

let status: PersistenceStatus = 'loading'
let started = false
let isInitialLoad = true
let initialLoadFailed = false
let saveFailed = false
let errorDuringSave = false
let changedWhileUnpersisted = false
let handlers: PersistenceErrorHandlers | null = null

const statusListeners = new Set<() => void>()

const setStatus = (next: PersistenceStatus) => {
  status = next
  for (const listener of statusListeners) listener()
}

const handleIgnoredError = (error: unknown) => {
  if (isInitialLoad) {
    // On a fresh database TinyBase loads before its object stores exist.
    // The first save creates them, so this means there is no data yet.
    if (isErrorNamed(error, 'NotFoundError')) return

    console.error(error)
    // The initial load reads the database more than once.
    if (!initialLoadFailed) handlers?.onLoadError(error)
    initialLoadFailed = true
    return
  }

  console.error(error)

  if (persister.getStatus() === PERSISTER_SAVING) {
    errorDuringSave = true
    if (!saveFailed) handlers?.onSaveError(error)
    saveFailed = true
  }
}

const persister = createIndexedDbPersister(
  store,
  import.meta.env.VITE_DB_NAME,
  undefined,
  handleIgnoredError,
)

persister.addStatusListener((_, persisterStatus) => {
  if (persisterStatus === PERSISTER_SAVING) errorDuringSave = false
  // Every save writes the whole store, so one successful save
  // persists changes from earlier failed saves too.
  if (persisterStatus === PERSISTER_IDLE && !errorDuringSave) saveFailed = false
})

store.addDidFinishTransactionListener(() => {
  if (status !== 'failed') return

  const [tableChanges, valueChanges] = store.getTransactionChanges()
  if (Object.keys(tableChanges).length > 0 || Object.keys(valueChanges).length > 0)
    changedWhileUnpersisted = true
})

export const startPersistence = async (errorHandlers: PersistenceErrorHandlers) => {
  handlers = errorHandlers
  if (started) return
  started = true

  await persister.startAutoLoad()
  isInitialLoad = false

  if (initialLoadFailed) {
    setStatus('failed')
    return
  }

  await persister.startAutoSave()
  setStatus('loaded')
}

export const hasUnsavedChanges = () =>
  status === 'failed'
    ? changedWhileUnpersisted
    : persister.getStatus() === PERSISTER_SAVING || saveFailed

const subscribe = (listener: () => void) => {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

export const usePersistenceStatus = () => useSyncExternalStore(subscribe, () => status)
