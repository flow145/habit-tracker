import { Form } from '@base-ui/react/form'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { authErrors, deleteUser, OTP_LENGTH } from '~/shared/auth'
import { Button } from '~/shared/ui/Button'
import { Dialog } from '~/shared/ui/Dialog'
import { OTPField } from '~/shared/ui/OTPField'
import { showSnackbar } from '~/shared/ui/Snackbar'

import styles from './DeleteAccountDialog.module.css'
import { useOtpChallenge } from './otp-challenge'
import { useOtpMessages } from './useOtpMessages'

type DeleteStep = 'confirm' | 'otp'
type DeleteErrors = Partial<Record<'otp', string>>

export interface DeleteAccountDialogProps {
  email: string
  handle: ReturnType<typeof Dialog.createHandle>
}

export const DeleteAccountDialog = ({ email, handle }: DeleteAccountDialogProps) => {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [step, setStep] = useState<DeleteStep>('confirm')
  const [otp, setOtp] = useState('')
  const [errors, setErrors] = useState<DeleteErrors>({})
  const [isDeletePending, setIsDeletePending] = useState(false)
  const otpInputRef = useRef<HTMLInputElement>(null)

  const { send, verify, isSending, resendSeconds } = useOtpChallenge({
    email,
    purpose: 'user-deletion',
  })
  const { validateOtp, reportVerifyError } = useOtpMessages()

  const isPending = isDeletePending || isSending

  useEffect(() => {
    if (step === 'otp') otpInputRef.current?.focus()
  }, [step])

  const handleOpenChange = (open: boolean) => {
    if (!isPending) setIsOpen(open)
  }

  const handleOpenChangeComplete = (open: boolean) => {
    if (open) return
    setStep('confirm')
    setOtp('')
    setErrors({})
  }

  const requestOtp = async () => {
    const { status } = await send()
    if (status === 'error') showSnackbar(t('notifications.requestFailed'))
    return status === 'sent'
  }

  const verifyOtp = async () => {
    const { status, error } = await verify(otp)
    if (status !== 'error') return status === 'verified'

    const message = reportVerifyError(error)
    if (message) setErrors({ otp: message })
    return false
  }

  const handleDelete = async () => {
    if (isPending) return
    setIsDeletePending(true)

    try {
      if (step === 'otp' && !(await verifyOtp())) {
        setIsDeletePending(false)
        return
      }

      const { error } = await deleteUser()

      if (!error) {
        showSnackbar(t('notifications.accountDeleted'))
        return
      }

      if (step === 'confirm' && error.code === authErrors.SESSION_EXPIRED) {
        const isSent = await requestOtp()
        setIsDeletePending(false)
        if (isSent) {
          setErrors({})
          setStep('otp')
        }
        return
      }

      setIsDeletePending(false)
      showSnackbar(t('notifications.requestFailed'))
    } catch {
      setIsDeletePending(false)
      showSnackbar(t('notifications.requestFailed'))
    }
  }

  const handleResend = async () => {
    if (await requestOtp()) {
      setErrors({})
      otpInputRef.current?.focus()
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
      title={t('Sync.deleteAccountDialog.title')}
      handle={handle}
    >
      <Form key={step} className={styles.form} errors={errors} onFormSubmit={handleDelete}>
        <div className={styles.text}>
          <Dialog.Title className='title'>{t('Sync.deleteAccountDialog.title')}</Dialog.Title>
          <Dialog.Description className='body'>
            {t('Sync.deleteAccountDialog.description')}
          </Dialog.Description>
        </div>
        {step === 'otp' && (
          <div className={styles.reveal}>
            <OTPField
              className={styles.otp}
              name='otp'
              label={t('Sync.otpLabel')}
              autoComplete='one-time-code'
              value={otp}
              onValueChange={setOtp}
              validate={validateOtp}
              length={OTP_LENGTH}
              disabled={isDeletePending}
              firstInputRef={otpInputRef}
            />
          </div>
        )}
        <div className={styles.actions}>
          {step === 'otp' && (
            <Button
              type='button'
              variant='ghost'
              loading={isSending}
              disabled={isPending || resendSeconds > 0}
              onClick={handleResend}
            >
              {resendSeconds > 0
                ? t('Sync.deleteAccountDialog.resendCountdown', { seconds: resendSeconds })
                : t('Sync.deleteAccountDialog.resend')}
            </Button>
          )}
          <div className={styles.actionGroup}>
            <Dialog.Close>
              <Button type='button' variant='ghost' disabled={isPending}>
                {t('Sync.cancel')}
              </Button>
            </Dialog.Close>
            <Button type='submit' color='danger' loading={isDeletePending} disabled={isSending}>
              {t('shared.delete')}
            </Button>
          </div>
        </div>
      </Form>
    </Dialog>
  )
}
