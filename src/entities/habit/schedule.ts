import type { IntervalUnit } from '~/shared/api'

const MAX_DAYS_PER_INTERVAL_UNIT: Record<IntervalUnit, number> = {
  days: 1,
  weeks: 7,
  months: 31,
}

/** A Habit can be completed at most once per Day, so frequency can't exceed the interval's days. */
export const getMaxFrequency = (interval: number, intervalUnit: IntervalUnit): number =>
  interval * MAX_DAYS_PER_INTERVAL_UNIT[intervalUnit]
