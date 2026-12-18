import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { store } from '~/shared/api'
import { date, day } from '~/shared/tests'

import { useHabit, useHabitEntries, useHabits } from './hooks'
import { entryToRow, getEntryRowId, habitToRow } from './mapping'
import { makeEntry, makeHabit } from './testUtils'

// The hooks read the app's store, so each test starts from an empty one.
afterEach(() => {
  store.delTables()
})

describe('useHabits', () => {
  it('returns valid Habits sorted by creation time', () => {
    const later = makeHabit({ id: 'later', createdAt: date(2) })
    const earlier = makeHabit({ id: 'earlier', createdAt: date(1) })
    store.setRow('habits', later.id, habitToRow(later))
    store.setRow('habits', earlier.id, habitToRow(earlier))
    store.setRow('habits', 'partial', { name: 'Merged back' } as never)

    const { result } = renderHook(() => useHabits())

    expect(result.current).toEqual([earlier, later])
  })

  it('updates when a Habit is added', () => {
    const { result } = renderHook(() => useHabits())
    const habit = makeHabit()

    act(() => {
      store.setRow('habits', habit.id, habitToRow(habit))
    })

    expect(result.current).toEqual([habit])
  })
})

describe('useHabit', () => {
  it('returns the Habit', () => {
    const habit = makeHabit()
    store.setRow('habits', habit.id, habitToRow(habit))

    const { result } = renderHook(() => useHabit(habit.id))

    expect(result.current).toEqual(habit)
  })

  it('returns null for a missing or incomplete Habit', () => {
    store.setRow('habits', 'partial', { name: 'Merged back' } as never)

    expect(renderHook(() => useHabit('missing')).result.current).toBeNull()
    expect(renderHook(() => useHabit('partial')).result.current).toBeNull()
  })
})

describe('useHabitEntries', () => {
  const addEntry = (habitId: string, entryDay = day(1)) => {
    const entry = makeEntry({ id: getEntryRowId(habitId, entryDay.value), habitId, day: entryDay })
    store.setRow('entries', entry.id, entryToRow(entry))
    return entry
  }

  it("returns the Habit's valid Entries keyed by Day", () => {
    const habit = makeHabit()
    store.setRow('habits', habit.id, habitToRow(habit))
    const first = addEntry(habit.id, day(1))
    const second = addEntry(habit.id, day(2))
    addEntry('habit-2', day(1))
    store.setRow('entries', getEntryRowId(habit.id, day(3).value), {
      habitId: habit.id,
    } as never)

    const { result } = renderHook(() => useHabitEntries(habit.id))

    expect(result.current).toEqual({ [first.day]: first, [second.day]: second })
  })

  it('updates when an Entry is removed', () => {
    const entry = addEntry('habit-1')
    const { result } = renderHook(() => useHabitEntries('habit-1'))

    act(() => {
      store.delRow('entries', entry.id)
    })

    expect(result.current).toEqual({})
  })
})
