import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'

import { addHabit } from '~/entities/habit'
import { HabitForm, type HabitFormValues } from '~/features/habit-editor'
import { usePersistenceStatus } from '~/shared/api'
import { usePageTitle } from '~/shared/lib'
import { Path } from '~/shared/routes'
import { Button } from '~/shared/ui/Button'
import { Layout } from '~/shared/ui/Layout'
import { showSnackbar } from '~/shared/ui/Snackbar'

export const AddHabit = () => {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const persistenceStatus = usePersistenceStatus()

  usePageTitle(t('AddHabit.title'))

  const handleSubmit = ({ name, notes, color, schedule }: HabitFormValues) => {
    try {
      addHabit({ name, notes, color, schedule })
      showSnackbar(t('notifications.habitAdded'))
      navigate(Path.Home, { replace: true })
    } catch (error) {
      console.error(error)
      showSnackbar(t('notifications.changeFailed'))
    }
  }

  return (
    <Layout
      title={t('AddHabit.title')}
      startSlot={
        <Button
          variant='ghost'
          icon={<ChevronLeft />}
          as='Link'
          to={Path.Home}
          aria-label={t('shared.back')}
        />
      }
    >
      {persistenceStatus !== 'loading' && <HabitForm onSubmit={handleSubmit} />}
    </Layout>
  )
}
