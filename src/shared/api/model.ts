import type { DayString } from '~/shared/lib'

export const INTERVAL_UNITS = ['days', 'weeks', 'months'] as const
export const EXPLICIT_STATUSES = ['complete'] as const
export const HABIT_COLORS = [
  'slate',
  'gold',
  'bronze',
  'brown',
  'yellow',
  'amber',
  'orange',
  'tomato',
  'red',
  'ruby',
  'crimson',
  'pink',
  'plum',
  'purple',
  'violet',
  'iris',
  'indigo',
  'blue',
  'cyan',
  'teal',
  'jade',
  'green',
  'grass',
  'lime',
  'mint',
  'sky',
] as const

export type IntervalUnit = (typeof INTERVAL_UNITS)[number]
export type ExplicitStatus = (typeof EXPLICIT_STATUSES)[number]
export type HabitColor = (typeof HABIT_COLORS)[number]

export interface Schedule {
  frequency: number
  interval: number
  intervalUnit: IntervalUnit
}

export interface Habit {
  id: string
  name: string
  notes: string
  color: HabitColor
  schedule: Schedule
  createdAt: Date
  updatedAt: Date
}

export interface Entry {
  id: string
  habitId: string
  status: ExplicitStatus
  day: DayString
  createdAt: Date
  updatedAt: Date
}
