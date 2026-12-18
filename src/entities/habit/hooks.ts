import { useMemo } from 'react'

import {
  ENTRIES_BY_HABIT_ID,
  type Entry,
  type Habit,
  indexes,
  store,
  useRow,
  useSliceRowIds,
  useTable,
} from '~/shared/api'

import { rowToEntry, rowToHabit } from './mapping'

export type EntriesByDay = Record<string, Entry>

/** Valid Habits sorted by creation time. Incomplete rows are ignored. */
export const useHabits = (): Habit[] => {
  const table = useTable('habits', store)

  return useMemo(
    () =>
      Object.entries(table)
        .map(([id, row]) => rowToHabit(id, row))
        .filter((habit) => habit !== null)
        .sort((first, second) => first.createdAt.getTime() - second.createdAt.getTime()),
    [table],
  )
}

/** The Habit, or `null` when it doesn't exist or its row is incomplete. */
export const useHabit = (id: string): Habit | null => {
  const row = useRow('habits', id, store)
  return useMemo(() => rowToHabit(id, row), [id, row])
}

/** A Habit's valid Entries keyed by Day. */
export const useHabitEntries = (habitId: string): EntriesByDay => {
  const entryIds = useSliceRowIds(ENTRIES_BY_HABIT_ID, habitId, indexes)
  const table = useTable('entries', store)

  return useMemo(() => {
    const entries: EntriesByDay = {}

    for (const id of entryIds) {
      const row = table[id]
      const entry = row && rowToEntry(id, row)
      if (entry) entries[entry.day] = entry
    }

    return entries
  }, [entryIds, table])
}
