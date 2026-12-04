import { clsx } from 'clsx'
import type { ComponentProps } from 'react'

import styles from './Badge.module.css'

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

export interface BadgeProps extends ComponentProps<'span'> {
  variant?: BadgeVariant
}

export const Badge = ({ variant = 'neutral', className, ...props }: BadgeProps) => (
  <span className={clsx(styles.badge, 'hint', styles[variant], className)} {...props} />
)
