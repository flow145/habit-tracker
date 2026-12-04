export { EntityNotFoundError } from './errors'
export {
  entryToRow,
  getEntryRowId,
  habitToRow,
  rowToEntry,
  rowToHabit,
  scheduleSchema,
} from './mapping'
export {
  type Entry,
  EXPLICIT_STATUSES,
  type ExplicitStatus,
  HABIT_COLORS,
  type Habit,
  type HabitColor,
  INTERVAL_UNITS,
  type IntervalUnit,
  type Schedule,
} from './model'
export {
  hasUnsavedChanges,
  type PersistenceErrorHandlers,
  type PersistenceStatus,
  startPersistence,
  usePersistenceStatus,
} from './persistence'
export { type EntryRow, type HabitRow, type TablesSchema, tablesSchema } from './schema'
export {
  createHabitStore,
  ENTRIES_BY_HABIT_ID,
  type HabitIndexes,
  type HabitStore,
  indexes,
  store,
  useRow,
  useSliceRowIds,
  useTable,
} from './store'
export {
  clearLastSync,
  type SyncOptions,
  type SyncStatus,
  startSync,
  stopSync,
  useLastSyncTime,
  useSyncStatus,
} from './sync'
