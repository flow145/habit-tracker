import { useTranslation } from 'react-i18next'

import { OTP_LENGTH } from '~/shared/auth'
import { showSnackbar } from '~/shared/ui/Snackbar'

import type { OtpVerifyError } from './otp-challenge'

export const useOtpMessages = () => {
  const { t } = useTranslation()

  const validateOtp = (value: unknown) => {
    const text = typeof value === 'string' ? value : ''
    return text.length < OTP_LENGTH ? t('Sync.errors.otpIncomplete', { length: OTP_LENGTH }) : null
  }

  /** Shows a snackbar, or returns a message for the OTP field. */
  const reportVerifyError = (error: OtpVerifyError): string | null => {
    switch (error) {
      case 'invalid-otp':
        return t('Sync.errors.otpInvalid')
      case 'expired':
        return t('Sync.errors.otpExpired')
      case 'too-many-attempts':
        showSnackbar(t('Sync.errors.otpTooManyAttempts'))
        return null
      case 'failed':
        showSnackbar(t('notifications.requestFailed'))
        return null
    }
  }

  return { validateOtp, reportVerifyError }
}
