import { useMemo } from 'react'

import { Day, type DayRange, type DayString, useCurrentDay } from '~/shared/lib'

import { computeDayStatuses, type DayStatus } from './day-statuses'
import { useHabit, useHabitEntries } from './hooks'
import { calculateStrength } from './strength'

interface AllDayStatuses {
  dayStatuses: DayStatus[]
  strength: number
  today: Day
}

const useAllDayStatuses = (habitId: string): AllDayStatuses | null => {
  const schedule = useHabit(habitId)?.schedule
  const entries = useHabitEntries(habitId)
  const today = useCurrentDay()

  return useMemo(() => {
    if (!schedule) return null

    const pastEntries = Object.fromEntries(
      Object.entries(entries).filter(([day]) => day <= today.value),
    )
    const days = Object.keys(pastEntries)

    if (days.length === 0) return { dayStatuses: [], strength: 0, today }

    // biome-ignore lint/complexity/useMathMinMax: Math.min doesn't compare strings
    const firstDay = days.reduce((earliest, day) => (day < earliest ? day : earliest))

    const dayStatuses = computeDayStatuses({
      start: new Day(firstDay as DayString),
      end: today,
      entries: pastEntries,
      schedule,
    })
    const strength = calculateStrength(dayStatuses, schedule).at(-1) ?? 0

    return { dayStatuses, strength, today }
  }, [schedule, entries, today])
}

export const useDayStatuses = (habitId: string, range: DayRange): DayStatus[] => {
  const allDayStatuses = useAllDayStatuses(habitId)
  const startValue = range.start.value
  const endValue = range.end.value

  return useMemo(() => {
    if (!allDayStatuses) return []

    const { dayStatuses, today } = allDayStatuses
    const start = new Day(startValue)
    const end = endValue < today.value ? new Day(endValue) : today
    const firstDay = dayStatuses[0]?.day
    const offset = firstDay ? start.differenceInDays(firstDay) : 0

    return Day.eachDayOfInterval(start, end).map<DayStatus>(
      (day, index) => dayStatuses[offset + index] ?? { day, status: 'incomplete' },
    )
  }, [allDayStatuses, startValue, endValue])
}

export const useHabitStrength = (habitId: string): number => {
  const strength = useAllDayStatuses(habitId)?.strength ?? 0
  return Math.round(strength * 100)
}
