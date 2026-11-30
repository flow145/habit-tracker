import type { Row } from 'tinybase/with-schemas'

import { EXPLICIT_STATUSES, HABIT_COLORS } from './model'

export const tablesSchema = {
  habits: {
    name: { type: 'string', required: true },
    notes: { type: 'string', default: '' },
    color: { enum: HABIT_COLORS, required: true },
    schedule: { type: 'object', required: true },
    createdAt: { type: 'string', required: true },
    updatedAt: { type: 'string', required: true },
  },
  entries: {
    habitId: { type: 'string', required: true },
    day: { type: 'string', required: true },
    status: { enum: EXPLICIT_STATUSES, required: true },
    createdAt: { type: 'string', required: true },
    updatedAt: { type: 'string', required: true },
  },
} as const

export type TablesSchema = typeof tablesSchema
export type HabitRow = Row<TablesSchema, 'habits'>
export type EntryRow = Row<TablesSchema, 'entries'>
