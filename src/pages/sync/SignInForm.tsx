import { Form } from '@base-ui/react/form'
import { clsx } from 'clsx'
import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { OTP_LENGTH } from '~/shared/auth'
import { Path } from '~/shared/routes'
import { Button } from '~/shared/ui/Button'
import { Layout } from '~/shared/ui/Layout'
import { OTPField } from '~/shared/ui/OTPField'
import { showSnackbar } from '~/shared/ui/Snackbar'
import { TextField } from '~/shared/ui/TextField'

import { useOtpChallenge } from './otp-challenge'
import styles from './Sync.module.css'
import { useOtpMessages } from './useOtpMessages'

type SignInStep = 'email' | 'otp'
type SignInErrors = Partial<Record<'email' | 'otp', string>>

const emailSchema = z.email()

export const SignInForm = () => {
  const { t } = useTranslation()
  const [step, setStep] = useState<SignInStep>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [errors, setErrors] = useState<SignInErrors>({})
  const emailFieldRef = useRef<HTMLInputElement>(null)
  const otpInputRef = useRef<HTMLInputElement>(null)

  const trimmedEmail = email.trim()

  const { send, verify, isSending, isVerifying, resendSeconds } = useOtpChallenge({
    email: trimmedEmail,
    purpose: 'sign-in',
  })
  const { validateOtp, reportVerifyError } = useOtpMessages()

  useEffect(() => {
    if (step === 'email') emailFieldRef.current?.focus()
    if (step === 'otp') otpInputRef.current?.focus()
  }, [step])

  const validateEmail = (value: unknown) => {
    const text = typeof value === 'string' ? value.trim() : ''
    if (!text) return t('Sync.errors.emailRequired')
    return emailSchema.safeParse(text).success ? null : t('Sync.errors.emailInvalid')
  }

  const requestOtp = async () => {
    const { status, error } = await send()

    if (status === 'busy') return

    if (status === 'error') {
      if (error === 'invalid-email') setErrors({ email: t('Sync.errors.emailInvalid') })
      else showSnackbar(t('notifications.requestFailed'))
      return
    }

    setErrors({})
    setStep('otp')
    otpInputRef.current?.focus()
  }

  const signIn = async () => {
    const { status, error } = await verify(otp)
    if (status !== 'error') return

    const message = reportVerifyError(error)
    if (message) setErrors({ otp: message })
  }

  const handleSubmit = () => {
    if (step === 'email') {
      requestOtp()
      return
    }

    signIn()
  }

  const handleBack = () => {
    setStep('email')
    setOtp('')
    setErrors({})
  }

  const backButton =
    step === 'email' ? (
      <Button
        variant='ghost'
        icon={<ChevronLeft />}
        as='Link'
        to={Path.Home}
        aria-label={t('shared.back')}
      />
    ) : (
      <Button
        type='button'
        variant='ghost'
        icon={<ChevronLeft />}
        onClick={handleBack}
        disabled={isVerifying}
        aria-label={t('shared.back')}
      />
    )

  return (
    <Layout title={t('Sync.title')} startSlot={backButton}>
      <Form key={step} className={styles.content} errors={errors} onFormSubmit={handleSubmit}>
        <h2 className={clsx('subheading', styles.description)}>{t('Sync.description')}</h2>
        <TextField
          name='email'
          label={t('Sync.email')}
          type='email'
          autoComplete='email'
          placeholder={t('Sync.emailPlaceholder')}
          value={email}
          onValueChange={setEmail}
          validate={validateEmail}
          disabled={isSending || step === 'otp'}
          ref={emailFieldRef}
        />
        {step === 'otp' && (
          <div className={styles.reveal}>
            <OTPField
              className={styles.otp}
              name='otp'
              label={t('Sync.otpLabel')}
              autoComplete='one-time-code'
              autoSubmit
              value={otp}
              onValueChange={setOtp}
              validate={validateOtp}
              length={OTP_LENGTH}
              disabled={isVerifying}
              firstInputRef={otpInputRef}
            />
          </div>
        )}
        <div className={styles.actions}>
          {step === 'email' && (
            <Button type='submit' loading={isSending}>
              {t('Sync.sendCode')}
            </Button>
          )}
          {step === 'otp' && (
            <>
              <Button type='submit' loading={isVerifying}>
                {t('Sync.signIn')}
              </Button>
              <Button
                type='button'
                variant='ghost'
                loading={isSending}
                disabled={isSending || isVerifying || resendSeconds > 0}
                onClick={requestOtp}
              >
                {resendSeconds > 0
                  ? t('Sync.resendCodeCountdown', { seconds: resendSeconds })
                  : t('Sync.resendCode')}
              </Button>
            </>
          )}
        </div>
      </Form>
    </Layout>
  )
}
