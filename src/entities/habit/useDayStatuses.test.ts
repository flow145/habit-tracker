import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type Habit, store } from '~/shared/api'
import type { Day } from '~/shared/lib'
import { date, day } from '~/shared/tests'

import { entryToRow, getEntryRowId, habitToRow } from './mapping'
import { makeEntry, makeHabit } from './testUtils'
import { useDayStatuses, useHabitStrength } from './useDayStatuses'

const TODAY = 10
const twoEveryThreeDays = { frequency: 2, interval: 3, intervalUnit: 'days' } as const

const seedHabit = (overrides: Partial<Habit> = {}) => {
  const habit = makeHabit(overrides)
  store.setRow('habits', habit.id, habitToRow(habit))
  return habit
}

const seedCompletions = (habitId: string, ...days: Day[]) => {
  for (const completedDay of days) {
    const id = getEntryRowId(habitId, completedDay.value)
    store.setRow('entries', id, entryToRow(makeEntry({ id, habitId, day: completedDay })))
  }
}

const statusesOf = (entries: { day: Day; status: string }[]) =>
  entries.map(({ day, status }) => [day.value, status])

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(date(TODAY, 1, 12))
})

// The hooks read the app's store, so each test starts from an empty one.
afterEach(() => {
  store.delTables()
  vi.useRealTimers()
})

describe('useDayStatuses', () => {
  it('returns a Status for each Day in the range', () => {
    const habit = seedHabit()
    seedCompletions(habit.id, day(9))

    const { result } = renderHook(() => useDayStatuses(habit.id, { start: day(8), end: day(10) }))

    expect(statusesOf(result.current)).toEqual([
      [day(8).value, 'incomplete'],
      [day(9).value, 'complete'],
      [day(10).value, 'incomplete'],
    ])
  })

  it('stops at today', () => {
    const habit = seedHabit()

    const { result } = renderHook(() => useDayStatuses(habit.id, { start: day(9), end: day(12) }))

    expect(statusesOf(result.current)).toEqual([
      [day(9).value, 'incomplete'],
      [day(10).value, 'incomplete'],
    ])
  })

  it('treats Days before the first Completion as incomplete', () => {
    const habit = seedHabit()
    seedCompletions(habit.id, day(9))

    const { result } = renderHook(() => useDayStatuses(habit.id, { start: day(5), end: day(6) }))

    expect(statusesOf(result.current)).toEqual([
      [day(5).value, 'incomplete'],
      [day(6).value, 'incomplete'],
    ])
  })

  it('counts Completions after the range end', () => {
    const habit = seedHabit({ schedule: twoEveryThreeDays })
    seedCompletions(habit.id, day(5), day(7))

    const { result } = renderHook(() => useDayStatuses(habit.id, { start: day(5), end: day(6) }))

    expect(statusesOf(result.current)).toEqual([
      [day(5).value, 'complete'],
      [day(6).value, 'not-required'],
    ])
  })

  it('counts a future Completion only once its Day arrives', () => {
    const habit = seedHabit({ schedule: twoEveryThreeDays })
    seedCompletions(habit.id, day(9), day(11))

    const { result } = renderHook(() => useDayStatuses(habit.id, { start: day(9), end: day(11) }))

    expect(statusesOf(result.current)).toEqual([
      [day(9).value, 'complete'],
      [day(10).value, 'incomplete'],
    ])

    act(() => {
      vi.setSystemTime(date(TODAY + 1))
      vi.advanceTimersByTime(60_000)
    })

    expect(statusesOf(result.current)).toEqual([
      [day(9).value, 'complete'],
      [day(10).value, 'not-required'],
      [day(11).value, 'complete'],
    ])
  })

  it('updates when a Completion changes', () => {
    const habit = seedHabit()
    const { result } = renderHook(() => useDayStatuses(habit.id, { start: day(10), end: day(10) }))

    act(() => seedCompletions(habit.id, day(10)))

    expect(statusesOf(result.current)).toEqual([[day(10).value, 'complete']])
  })

  it('returns nothing for a missing Habit', () => {
    const { result } = renderHook(() => useDayStatuses('missing', { start: day(8), end: day(10) }))

    expect(result.current).toEqual([])
  })
})

describe('useHabitStrength', () => {
  it('returns the current strength as a whole percentage', () => {
    const habit = seedHabit()
    seedCompletions(habit.id, day(TODAY))

    const { result } = renderHook(() => useHabitStrength(habit.id))

    expect(result.current).toBe(5)
  })

  it('is 0 without Completions', () => {
    const habit = seedHabit()

    const { result } = renderHook(() => useHabitStrength(habit.id))

    expect(result.current).toBe(0)
  })

  it('ignores future Completions', () => {
    const habit = seedHabit()
    seedCompletions(habit.id, day(TODAY + 1))

    const { result } = renderHook(() => useHabitStrength(habit.id))

    expect(result.current).toBe(0)
  })

  it('is 0 for a missing Habit', () => {
    const { result } = renderHook(() => useHabitStrength('missing'))

    expect(result.current).toBe(0)
  })
})
