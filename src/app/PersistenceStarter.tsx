import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { hasUnsavedChanges, startPersistence } from '~/shared/api'
import { isErrorNamed } from '~/shared/lib'
import { showSnackbar } from '~/shared/ui/Snackbar'

export const PersistenceStarter = () => {
  const { t } = useTranslation()

  useEffect(() => {
    startPersistence({
      onLoadError: () => showSnackbar(t('notifications.loadFailed')),
      onSaveError: (error) =>
        showSnackbar(
          t(
            isErrorNamed(error, 'QuotaExceededError')
              ? 'notifications.storageFull'
              : 'notifications.saveFailed',
          ),
        ),
    })
  }, [t])

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) event.preventDefault()
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [])

  return null
}
