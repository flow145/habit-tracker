import { clsx } from 'clsx'
import { ChevronLeft, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { signOut } from '~/entities/auth'
import { type SyncStatus as Status, useLastSyncTime, useSyncStatus } from '~/features/sync'
import { Path } from '~/shared/routes'
import { Badge, type BadgeVariant } from '~/shared/ui/Badge'
import { Button } from '~/shared/ui/Button'
import { Dialog } from '~/shared/ui/Dialog'
import { Layout } from '~/shared/ui/Layout'
import { showSnackbar } from '~/shared/ui/Snackbar'

import { DeleteAccountDialog } from './DeleteAccountDialog'
import styles from './Sync.module.css'

const badgeVariants: Record<Status, BadgeVariant> = {
  connecting: 'info',
  connected: 'success',
  offline: 'warning',
  error: 'danger',
}

const signOutDialog = Dialog.createHandle()
const deleteAccountDialog = Dialog.createHandle()

export interface SyncStatusProps {
  email: string
}

export const SyncStatus = ({ email }: SyncStatusProps) => {
  const { t, i18n } = useTranslation()
  const [isSignOutDialogOpen, setIsSignOutDialogOpen] = useState(false)
  const [isSignOutPending, setIsSignOutPending] = useState(false)
  const syncStatus = useSyncStatus()
  const lastSyncTime = useLastSyncTime()

  const handleSignOutDialogOpenChange = (open: boolean) => {
    if (!isSignOutPending) setIsSignOutDialogOpen(open)
  }

  const handleSignOut = async () => {
    setIsSignOutPending(true)

    try {
      const { error } = await signOut()

      if (!error) return

      setIsSignOutPending(false)
      showSnackbar(t('notifications.requestFailed'))
    } catch {
      setIsSignOutPending(false)
      showSnackbar(t('notifications.requestFailed'))
    }
  }

  const backButton = (
    <Button
      variant='ghost'
      icon={<ChevronLeft />}
      as='Link'
      to={Path.Home}
      aria-label={t('shared.back')}
    />
  )

  return (
    <Layout title={t('Sync.title')} startSlot={backButton}>
      <div className={styles.content}>
        <div className={styles.account}>
          <h2 className={clsx('subheading', styles.description)}>
            {t('Sync.signedInAs', { email })}
          </h2>
          <div className={styles.status}>
            <Badge variant={badgeVariants[syncStatus]} role='status'>
              {t(`Sync.status.${syncStatus}`)}
            </Badge>
            {lastSyncTime !== null && (
              <p className={clsx('hint', styles.lastSync)}>
                {t('Sync.lastSync', {
                  time: new Date(lastSyncTime).toLocaleString(i18n.language),
                })}
              </p>
            )}
          </div>
        </div>
        <div className={styles.actions}>
          <Dialog.Trigger handle={signOutDialog}>
            <Button type='button' variant='muted'>
              {t('Sync.signOut')}
            </Button>
          </Dialog.Trigger>
          <Dialog.Trigger handle={deleteAccountDialog}>
            <Button type='button' variant='ghost' color='danger' icon={<Trash2 />}>
              {t('Sync.deleteAccount')}
            </Button>
          </Dialog.Trigger>
        </div>
      </div>

      <Dialog
        open={isSignOutDialogOpen}
        onOpenChange={handleSignOutDialogOpenChange}
        title={t('Sync.signOutDialog.title')}
        handle={signOutDialog}
      >
        <Dialog.Title className='title'>{t('Sync.signOutDialog.title')}</Dialog.Title>
        <Dialog.Description className={clsx(styles.dialogDescription, 'body')}>
          {t('Sync.signOutDialog.description')}
        </Dialog.Description>
        <div className={styles.dialogActions}>
          <Dialog.Close>
            <Button type='button' variant='ghost' disabled={isSignOutPending}>
              {t('Sync.cancel')}
            </Button>
          </Dialog.Close>
          <Button type='button' loading={isSignOutPending} onClick={handleSignOut}>
            {t('Sync.signOut')}
          </Button>
        </div>
      </Dialog>

      <DeleteAccountDialog email={email} handle={deleteAccountDialog} />
    </Layout>
  )
}
