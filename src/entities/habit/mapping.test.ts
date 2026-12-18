import { describe, expect, it } from 'vitest'

import type { Entry, Habit } from '~/shared/api'
import type { DayString } from '~/shared/lib'

import {
  entryToRow,
  getEntryRowId,
  habitToRow,
  rowToEntry,
  rowToHabit,
  scheduleSchema,
} from './mapping'

const habit: Habit = {
  id: 'habit-1',
  name: 'Read',
  notes: 'Ten pages',
  color: 'indigo',
  schedule: { frequency: 2, interval: 1, intervalUnit: 'weeks' },
  createdAt: new Date('2026-01-01T08:00:00.000Z'),
  updatedAt: new Date('2026-01-02T08:00:00.000Z'),
}

const entry: Entry = {
  id: 'habit-1/2026-01-03',
  habitId: 'habit-1',
  day: '2026-01-03' as DayString,
  status: 'complete',
  createdAt: new Date('2026-01-03T08:00:00.000Z'),
  updatedAt: new Date('2026-01-03T08:00:00.000Z'),
}

describe('Habit mapping', () => {
  it('round-trips a Habit through its row', () => {
    expect(rowToHabit(habit.id, habitToRow(habit))).toEqual(habit)
  })

  it('stores timestamps as ISO strings', () => {
    expect(habitToRow(habit)).toMatchObject({
      createdAt: '2026-01-01T08:00:00.000Z',
      updatedAt: '2026-01-02T08:00:00.000Z',
    })
  })

  it('defaults missing notes to an empty string', () => {
    const { notes: _, ...row } = habitToRow(habit)
    expect(rowToHabit(habit.id, row)?.notes).toBe('')
  })

  it.each(['name', 'color', 'schedule', 'createdAt', 'updatedAt'] as const)(
    'rejects a row missing %s',
    (cell) => {
      const { [cell]: _, ...row } = habitToRow(habit)
      expect(rowToHabit(habit.id, row)).toBeNull()
    },
  )

  it('rejects an unknown color', () => {
    const row = { ...habitToRow(habit), color: 'chartreuse' }
    expect(rowToHabit(habit.id, row as never)).toBeNull()
  })

  it('rejects an invalid timestamp', () => {
    const row = { ...habitToRow(habit), createdAt: 'yesterday' }
    expect(rowToHabit(habit.id, row)).toBeNull()
  })

  it('rejects an invalid schedule', () => {
    const row = { ...habitToRow(habit), schedule: { frequency: 8, interval: 1 } }
    expect(rowToHabit(habit.id, row)).toBeNull()
  })

  it('copies the schedule so the row does not share it with the Habit', () => {
    expect(habitToRow(habit).schedule).not.toBe(habit.schedule)
  })
})

describe('Entry mapping', () => {
  it('round-trips an Entry through its row', () => {
    expect(rowToEntry(entry.id, entryToRow(entry))).toEqual(entry)
  })

  it.each(['habitId', 'day', 'status', 'createdAt', 'updatedAt'] as const)(
    'rejects a row missing %s',
    (cell) => {
      const { [cell]: _, ...row } = entryToRow(entry)
      expect(rowToEntry(entry.id, row)).toBeNull()
    },
  )

  it('rejects an invalid day', () => {
    const row = { ...entryToRow(entry), day: '2026-13-01' }
    expect(rowToEntry(entry.id, row)).toBeNull()
  })

  it('rejects a status that is not persisted', () => {
    const row = { ...entryToRow(entry), status: 'incomplete' }
    expect(rowToEntry(entry.id, row as never)).toBeNull()
  })

  it('builds the row ID from the Habit ID and Day', () => {
    expect(getEntryRowId('habit-1', '2026-01-03' as DayString)).toBe('habit-1/2026-01-03')
  })
})

describe('scheduleSchema', () => {
  it.each([
    { frequency: 1, interval: 1, intervalUnit: 'days' },
    { frequency: 7, interval: 1, intervalUnit: 'weeks' },
    { frequency: 14, interval: 2, intervalUnit: 'weeks' },
    { frequency: 31, interval: 1, intervalUnit: 'months' },
  ])('accepts $frequency per $interval $intervalUnit', (schedule) => {
    expect(scheduleSchema.safeParse(schedule).success).toBe(true)
  })

  it.each([
    { frequency: 2, interval: 1, intervalUnit: 'days' },
    { frequency: 8, interval: 1, intervalUnit: 'weeks' },
    { frequency: 32, interval: 1, intervalUnit: 'months' },
  ])('rejects $frequency per $interval $intervalUnit as longer than the interval', (schedule) => {
    expect(scheduleSchema.safeParse(schedule).success).toBe(false)
  })

  it.each([
    { frequency: 0, interval: 1, intervalUnit: 'days' },
    { frequency: 1, interval: 0, intervalUnit: 'days' },
    { frequency: 1.5, interval: 2, intervalUnit: 'days' },
    { frequency: 1, interval: 1, intervalUnit: 'years' },
  ])('rejects $frequency per $interval $intervalUnit as invalid', (schedule) => {
    expect(scheduleSchema.safeParse(schedule).success).toBe(false)
  })

  it('rejects unknown keys from a newer app version', () => {
    const schedule = { frequency: 1, interval: 1, intervalUnit: 'days', weekdays: [1] }
    expect(scheduleSchema.safeParse(schedule).success).toBe(false)
  })
})
