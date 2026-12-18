import type { PartialRow } from 'tinybase/with-schemas'
import { z } from 'zod'

import {
  type Entry,
  type EntryRow,
  EXPLICIT_STATUSES,
  HABIT_COLORS,
  type Habit,
  type HabitRow,
  INTERVAL_UNITS,
  type Schedule,
  type TablesSchema,
} from '~/shared/api'
import type { DayString } from '~/shared/lib'

import { getMaxFrequency } from './schedule'

// Merged data can bring back a deleted row with only some cells, so rows read
// from the store are treated as partial and rejected when incomplete.
type StoredRow<TableId extends keyof TablesSchema> = PartialRow<TablesSchema, TableId>

// Strict, because unknown keys come from a newer app version, and evaluating
// the schedule without them would ignore part of its meaning.
export const scheduleSchema = z
  .strictObject({
    frequency: z.int().positive(),
    interval: z.int().positive(),
    intervalUnit: z.enum(INTERVAL_UNITS),
  })
  .refine(
    ({ frequency, interval, intervalUnit }) => frequency <= getMaxFrequency(interval, intervalUnit),
    { message: 'Frequency exceeds the interval length' },
  ) satisfies z.ZodType<Schedule>

const timestampSchema = z.iso.datetime().transform((value) => new Date(value))

const habitRowSchema = z.object({
  name: z.string(),
  notes: z.string().default(''),
  color: z.enum(HABIT_COLORS),
  schedule: scheduleSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
})

const entryRowSchema = z.object({
  habitId: z.string(),
  day: z.iso.date().transform((value) => value as DayString),
  status: z.enum(EXPLICIT_STATUSES),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
})

export const getEntryRowId = (habitId: string, day: DayString): string => `${habitId}/${day}`

export const habitToRow = (habit: Habit): HabitRow => ({
  name: habit.name,
  notes: habit.notes,
  color: habit.color,
  schedule: { ...habit.schedule },
  createdAt: habit.createdAt.toISOString(),
  updatedAt: habit.updatedAt.toISOString(),
})

export const rowToHabit = (id: string, row: StoredRow<'habits'>): Habit | null => {
  const result = habitRowSchema.safeParse(row)
  return result.success ? { id, ...result.data } : null
}

export const entryToRow = (entry: Entry): EntryRow => ({
  habitId: entry.habitId,
  day: entry.day,
  status: entry.status,
  createdAt: entry.createdAt.toISOString(),
  updatedAt: entry.updatedAt.toISOString(),
})

export const rowToEntry = (id: string, row: StoredRow<'entries'>): Entry | null => {
  const result = entryRowSchema.safeParse(row)
  return result.success ? { id, ...result.data } : null
}
