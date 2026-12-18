import { createIndexes, createMergeableStore } from 'tinybase/with-schemas'
import { describe, expect, it } from 'vitest'

import {
  createHabitStore,
  ENTRIES_BY_HABIT_ID,
  EntityNotFoundError,
  type Habit,
  type HabitIndexes,
  type HabitStore,
  tablesSchema,
} from '~/shared/api'
import { date, day } from '~/shared/tests'

import { createHabitActions } from './actions'
import { entryToRow, getEntryRowId, habitToRow, rowToHabit } from './mapping'
import { makeEntry, makeHabit } from './testUtils'

const createTestActions = (
  { store, indexes }: { store: HabitStore; indexes: HabitIndexes } = createHabitStore(),
) => ({
  actions: createHabitActions({
    store,
    indexes,
    now: () => date(3),
    generateId: () => 'generated-id',
  }),
  store,
  indexes,
})

const seedHabit = (store: HabitStore, habit: Habit = makeHabit()) => {
  store.setRow('habits', habit.id, habitToRow(habit))
  return habit
}

const readHabit = (store: HabitStore, id: string) => rowToHabit(id, store.getRow('habits', id))

describe('addHabit', () => {
  it('stores a new Habit with trimmed text and creation timestamps', () => {
    const { actions, store } = createTestActions()

    const id = actions.addHabit({
      name: '  Read  ',
      notes: '  Ten pages  ',
      color: 'indigo',
      schedule: { frequency: 1, interval: 1, intervalUnit: 'days' },
    })

    expect(id).toBe('generated-id')
    expect(readHabit(store, id)).toEqual({
      id,
      name: 'Read',
      notes: 'Ten pages',
      color: 'indigo',
      schedule: { frequency: 1, interval: 1, intervalUnit: 'days' },
      createdAt: date(3),
      updatedAt: date(3),
    })
  })

  it('defaults notes to an empty string', () => {
    const { actions, store } = createTestActions()

    const id = actions.addHabit({
      name: 'Read',
      color: 'indigo',
      schedule: { frequency: 1, interval: 1, intervalUnit: 'days' },
    })

    expect(readHabit(store, id)?.notes).toBe('')
  })
})

describe('editHabit', () => {
  it('updates changed fields with trimmed text and a new updatedAt', () => {
    const { actions, store } = createTestActions()
    const habit = seedHabit(store)

    actions.editHabit({
      id: habit.id,
      name: '  Write  ',
      notes: '  One page  ',
      color: 'teal',
      schedule: { frequency: 3, interval: 1, intervalUnit: 'weeks' },
    })

    expect(readHabit(store, habit.id)).toEqual({
      ...habit,
      name: 'Write',
      notes: 'One page',
      color: 'teal',
      schedule: { frequency: 3, interval: 1, intervalUnit: 'weeks' },
      updatedAt: date(3),
    })
  })

  it('does not write when nothing changed', () => {
    const { actions, store } = createTestActions()
    const habit = seedHabit(store)
    let transactions = 0
    store.addDidFinishTransactionListener(() => transactions++)

    actions.editHabit({
      id: habit.id,
      name: ` ${habit.name} `,
      notes: habit.notes,
      color: habit.color,
      schedule: { ...habit.schedule },
    })

    expect(readHabit(store, habit.id)?.updatedAt).toEqual(habit.updatedAt)
    expect(transactions).toBe(0)
  })

  it('keeps a concurrent edit of another field on another device', () => {
    // Each device gets a clock so the order of the two edits is explicit.
    let time = date(2).getTime()
    const createDevice = (uniqueId: string) => {
      const store = createMergeableStore(uniqueId, () => time).setTablesSchema(tablesSchema)
      const indexes = createIndexes(store).setIndexDefinition(
        ENTRIES_BY_HABIT_ID,
        'entries',
        'habitId',
      )
      return createTestActions({ store, indexes })
    }
    const phone = createDevice('phone')
    const laptop = createDevice('laptop')
    const habit = seedHabit(phone.store)
    laptop.store.merge(phone.store)

    time += 1000
    phone.actions.editHabit({ id: habit.id, color: 'teal' })
    // The laptop's form still shows the old color and submits every field.
    time += 1000
    laptop.actions.editHabit({
      id: habit.id,
      name: 'Write',
      notes: habit.notes,
      color: habit.color,
      schedule: habit.schedule,
    })
    phone.store.merge(laptop.store)

    for (const { store } of [phone, laptop])
      expect(readHabit(store, habit.id)).toMatchObject({ name: 'Write', color: 'teal' })
  })

  it('throws when the Habit does not exist', () => {
    const { actions } = createTestActions()

    expect(() => actions.editHabit({ id: 'missing', name: 'Write' })).toThrow(EntityNotFoundError)
  })

  it('throws when the Habit row is incomplete', () => {
    const { actions, store } = createTestActions()
    store.setRow('habits', 'partial', { name: 'Read' } as never)

    expect(() => actions.editHabit({ id: 'partial', name: 'Write' })).toThrow(EntityNotFoundError)
  })
})

describe('toggleDay', () => {
  it('adds a complete Entry keyed by Habit and Day', () => {
    const { actions, store } = createTestActions()
    const habit = seedHabit(store)

    actions.toggleDay({ habitId: habit.id, day: day(2) })

    const entryId = getEntryRowId(habit.id, day(2).value)
    expect(store.getRow('entries', entryId)).toEqual(
      entryToRow(
        makeEntry({
          id: entryId,
          habitId: habit.id,
          day: day(2),
          createdAt: date(3),
          updatedAt: date(3),
        }),
      ),
    )
  })

  it('removes an existing Entry', () => {
    const { actions, store } = createTestActions()
    const habit = seedHabit(store)

    actions.toggleDay({ habitId: habit.id, day: day(2) })
    actions.toggleDay({ habitId: habit.id, day: day(2) })

    expect(store.getRowIds('entries')).toEqual([])
  })

  it('leaves Entries on other Days untouched', () => {
    const { actions, store } = createTestActions()
    const habit = seedHabit(store)

    actions.toggleDay({ habitId: habit.id, day: day(1) })
    actions.toggleDay({ habitId: habit.id, day: day(2) })

    expect(store.getRowIds('entries')).toEqual([
      getEntryRowId(habit.id, day(1).value),
      getEntryRowId(habit.id, day(2).value),
    ])
  })

  it('throws when the Habit does not exist', () => {
    const { actions, store } = createTestActions()

    expect(() => actions.toggleDay({ habitId: 'missing', day: day(2) })).toThrow(
      EntityNotFoundError,
    )
    expect(store.getRowIds('entries')).toEqual([])
  })
})

describe('deleteHabit', () => {
  it("deletes the Habit and its Entries in one transaction, keeping other Habits' Entries", () => {
    const { actions, store } = createTestActions()
    const habit = seedHabit(store)
    const other = seedHabit(store, makeHabit({ id: 'habit-2' }))
    for (const { id: habitId } of [habit, other])
      for (const entryDay of [day(1), day(2)]) {
        const id = getEntryRowId(habitId, entryDay.value)
        store.setRow('entries', id, entryToRow(makeEntry({ id, habitId, day: entryDay })))
      }
    let transactions = 0
    store.addDidFinishTransactionListener(() => transactions++)

    actions.deleteHabit(habit.id)

    expect(transactions).toBe(1)
    expect(store.getRowIds('habits')).toEqual([other.id])
    expect(store.getRowIds('entries')).toEqual([
      getEntryRowId(other.id, day(1).value),
      getEntryRowId(other.id, day(2).value),
    ])
  })

  it('throws when the Habit does not exist', () => {
    const { actions } = createTestActions()

    expect(() => actions.deleteHabit('missing')).toThrow(EntityNotFoundError)
  })
})
