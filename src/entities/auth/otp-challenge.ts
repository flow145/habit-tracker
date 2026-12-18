import { useRef, useState } from 'react'
import { z } from 'zod'

import { authClient, authErrors } from '~/shared/auth'
import { useCountdown } from '~/shared/lib'

import { signIn } from './auth-state'

const OTP_RESEND_COOLDOWN = 'OTP_RESEND_COOLDOWN'

export type OtpPurpose = 'sign-in' | 'user-deletion'

export type OtpSendResult =
  | { status: 'sent' | 'busy'; error: null }
  | { status: 'error'; error: 'invalid-email' | 'failed' }

export type OtpVerifyResult =
  | { status: 'verified' | 'busy'; error: null }
  | { status: 'error'; error: 'invalid-otp' | 'expired' | 'too-many-attempts' | 'failed' }

export type OtpSendError = Extract<OtpSendResult, { status: 'error' }>['error']
export type OtpVerifyError = Extract<OtpVerifyResult, { status: 'error' }>['error']

export interface OtpChallengeOptions {
  email: string
  purpose: OtpPurpose
}

const otpTypes = {
  'sign-in': 'sign-in',
  'user-deletion': 'email-verification',
} as const satisfies Record<OtpPurpose, string>

const verifyErrors: Partial<Record<string, OtpVerifyError>> = {
  [authErrors.INVALID_OTP]: 'invalid-otp',
  [authErrors.OTP_EXPIRED]: 'expired',
  [authErrors.TOO_MANY_ATTEMPTS]: 'too-many-attempts',
}

// better-fetch revives ISO date strings in JSON responses into `Date`s, so accept both.
const resendAvailableAtSchema = z.object({
  resendAvailableAt: z.union([z.date(), z.iso.datetime({ offset: true }).pipe(z.coerce.date())]),
})

const readResendAvailableAt = (value: unknown) => {
  const result = resendAvailableAtSchema.safeParse(value)
  return result.success ? result.data.resendAvailableAt : null
}

const requestOtp = async (
  email: string,
  purpose: OtpPurpose,
): Promise<{ resendAvailableAt: Date } | { error: OtpSendError }> => {
  try {
    const { data, error } = await authClient.emailOtp.sendVerificationOtp({
      email,
      type: otpTypes[purpose],
    })

    if (!error) return { resendAvailableAt: readResendAvailableAt(data) ?? new Date() }

    // A code was sent recently, so nothing new was sent, but the earlier code still works.
    const resendAvailableAt = error.code === OTP_RESEND_COOLDOWN && readResendAvailableAt(error)
    if (resendAvailableAt) return { resendAvailableAt }

    return { error: error.code === authErrors.INVALID_EMAIL ? 'invalid-email' : 'failed' }
  } catch {
    return { error: 'failed' }
  }
}

const verifyOtp = async (
  email: string,
  otp: string,
  purpose: OtpPurpose,
): Promise<OtpVerifyError | null> => {
  try {
    const { error } =
      purpose === 'sign-in'
        ? await signIn(email, otp)
        : await authClient.emailOtp.verifyEmail({ email, otp })

    if (!error) return null
    return (error.code && verifyErrors[error.code]) || 'failed'
  } catch {
    return 'failed'
  }
}

export const useOtpChallenge = ({ email, purpose }: OtpChallengeOptions) => {
  const [isSending, setIsSending] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [resendAvailableAt, setResendAvailableAt] = useState<Date | null>(null)
  const resendSeconds = useCountdown(resendAvailableAt)
  // A ref, so a second call before the next render still sees the pending request.
  const isPendingRef = useRef(false)

  const send = async (): Promise<OtpSendResult> => {
    if (isPendingRef.current) return { status: 'busy', error: null }
    isPendingRef.current = true
    setIsSending(true)

    const result = await requestOtp(email, purpose)

    isPendingRef.current = false
    setIsSending(false)

    if ('error' in result) return { status: 'error', error: result.error }

    setResendAvailableAt(result.resendAvailableAt)
    return { status: 'sent', error: null }
  }

  const verify = async (otp: string): Promise<OtpVerifyResult> => {
    if (isPendingRef.current) return { status: 'busy', error: null }
    isPendingRef.current = true
    setIsVerifying(true)

    const error = await verifyOtp(email, otp, purpose)

    isPendingRef.current = false
    setIsVerifying(false)

    return error ? { status: 'error', error } : { status: 'verified', error: null }
  }

  return { send, verify, isSending, isVerifying, resendSeconds }
}
