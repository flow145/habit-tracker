import { Meter } from '@base-ui/react/meter'
import { clsx } from 'clsx'
import { Check, ChevronRight, Squircle } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'

import {
  getNextStatus,
  type Status,
  toggleDay,
  useDayStatuses,
  useHabit,
  useHabitStrength,
} from '~/entities/habit'
import { EntityNotFoundError } from '~/shared/api'
import type { Day, DayRange } from '~/shared/lib'
import { showSnackbar } from '~/shared/ui/Snackbar'

import styles from './HabitItem.module.css'
import SquircleCheckIcon from './squircle-check.svg'

const STATUS_CONFIG: Record<Status, { icon: ReactElement; i18nKey: Status }> = {
  complete: { icon: <Check />, i18nKey: 'complete' },
  incomplete: { icon: <Squircle />, i18nKey: 'incomplete' },
  'not-required': { icon: <SquircleCheckIcon />, i18nKey: 'not-required' },
}

export interface HabitItemProps {
  habitId: string
  range: DayRange
}

export const HabitItem = ({ habitId, range }: HabitItemProps) => {
  const { t } = useTranslation()
  const habit = useHabit(habitId)
  const dayStatuses = useDayStatuses(habitId, range)
  const strength = useHabitStrength(habitId)

  if (!habit) return null

  const { color } = habit
  const colors = {
    '--bg-color': `var(--${color}-2)`,
    '--toggle-color': `var(--${color}-11)`,
    '--toggle-hover-color': `var(--${color}-12)`,
    '--muted-color': `var(--${color}-8)`,
    '--strength-color': `var(--${color}-8)`,
  }

  const handleToggleDay = (day: Day) => {
    try {
      toggleDay({ habitId, day })
    } catch (error) {
      console.error(error)
      showSnackbar(
        t(
          error instanceof EntityNotFoundError
            ? 'notifications.habitNotFound'
            : 'notifications.changeFailed',
        ),
      )
    }
  }

  return (
    <article className={styles.habit} style={colors}>
      <Link className={styles.link} to={`/${habit.id}`}>
        <h2 className={clsx(styles.name, 'subheading')}>{habit.name}</h2>
        <ChevronRight className={styles.chevron} />
      </Link>
      <ol className={styles.dayList}>
        {dayStatuses.map(({ day, status }) => {
          const nextStatus = getNextStatus(status)
          const isMuted = status === 'incomplete' || status === 'not-required'
          const { icon, i18nKey } = STATUS_CONFIG[status]

          return (
            <li key={day.value} className={styles.dayItem}>
              <button
                type='button'
                className={clsx(styles.dayToggle, isMuted && styles.muted)}
                aria-label={t('HabitItem.dayToggle', {
                  date: day.format('MMMM d'),
                  currentStatus: t(`HabitItem.dayStatus.${i18nKey}`),
                  nextStatus: t(`HabitItem.dayStatus.${nextStatus}`),
                })}
                onClick={() => handleToggleDay(day)}
              >
                {icon}
              </button>
            </li>
          )
        })}
      </ol>
      <Meter.Root
        className={styles.strength}
        aria-label={t('HabitItem.strength')}
        min={0}
        max={100}
        value={strength}
      >
        <Meter.Track className={styles.strengthTrack}>
          <Meter.Indicator className={styles.strengthBar} />
        </Meter.Track>
      </Meter.Root>
    </article>
  )
}
