import { v7 as uuidv7 } from 'uuid'

import {
  ENTRIES_BY_HABIT_ID,
  EntityNotFoundError,
  type HabitColor,
  type HabitIndexes,
  type HabitStore,
  indexes,
  type Schedule,
  store,
} from '~/shared/api'
import type { Day } from '~/shared/lib'

import { entryToRow, getEntryRowId, habitToRow, rowToHabit } from './mapping'

export interface HabitActionDependencies {
  store: HabitStore
  indexes: HabitIndexes
  now?: () => Date
  generateId?: () => string
}

export const createHabitActions = ({
  store,
  indexes,
  now = () => new Date(),
  generateId = uuidv7,
}: HabitActionDependencies) => {
  const getHabit = (id: string) => {
    const habit = rowToHabit(id, store.getRow('habits', id))
    if (!habit) throw new EntityNotFoundError('Habit', id)
    return habit
  }

  const addHabit = ({
    name,
    notes,
    color,
    schedule,
  }: {
    name: string
    notes?: string
    color: HabitColor
    schedule: Schedule
  }): string => {
    const id = generateId()
    const timestamp = now()

    store.setRow(
      'habits',
      id,
      habitToRow({
        id,
        name: name.trim(),
        notes: notes?.trim() ?? '',
        color,
        schedule,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    )

    return id
  }

  // Writes only cells that changed, so concurrent edits of other cells
  // on another device survive the merge.
  const editHabit = ({
    id,
    name,
    notes,
    color,
    schedule,
  }: {
    id: string
    name?: string
    notes?: string
    color?: HabitColor
    schedule?: Schedule
  }) => {
    const existing = getHabit(id)
    const changes = {
      ...(name !== undefined && name.trim() !== existing.name && { name: name.trim() }),
      ...(notes !== undefined && notes.trim() !== existing.notes && { notes: notes.trim() }),
      ...(color !== undefined && color !== existing.color && { color }),
      ...(schedule !== undefined &&
        !isSameSchedule(schedule, existing.schedule) && { schedule: { ...schedule } }),
    }

    if (Object.keys(changes).length === 0) return

    store.setPartialRow('habits', id, { ...changes, updatedAt: now().toISOString() })
  }

  const toggleDay = ({ habitId, day }: { habitId: string; day: Day }) => {
    getHabit(habitId)

    const entryId = getEntryRowId(habitId, day.value)

    if (store.hasRow('entries', entryId)) {
      store.delRow('entries', entryId)
      return
    }

    const timestamp = now()
    store.setRow(
      'entries',
      entryId,
      entryToRow({
        id: entryId,
        habitId,
        day: day.value,
        status: 'complete',
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    )
  }

  const deleteHabit = (id: string) => {
    getHabit(id)

    store.transaction(() => {
      for (const entryId of indexes.getSliceRowIds(ENTRIES_BY_HABIT_ID, id))
        store.delRow('entries', entryId)
      store.delRow('habits', id)
    })
  }

  return { addHabit, deleteHabit, editHabit, toggleDay }
}

const isSameSchedule = (first: Schedule, second: Schedule) =>
  first.frequency === second.frequency &&
  first.interval === second.interval &&
  first.intervalUnit === second.intervalUnit

export const { addHabit, deleteHabit, editHabit, toggleDay } = createHabitActions({
  store,
  indexes,
})
