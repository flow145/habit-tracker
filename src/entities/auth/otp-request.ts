import { authClient } from '~/shared/auth'

const OTP_RESEND_COOLDOWN = 'OTP_RESEND_COOLDOWN'

type OtpType = 'sign-in' | 'email-verification'

export type OtpRequestResult =
  /** `cooldown`: a code was sent recently; nothing new was sent. */
  | { status: 'sent' | 'cooldown'; resendAvailableAt: Date }
  | { status: 'error'; code: string | undefined }

const readResendAvailableAt = (value: unknown) => {
  if (typeof value !== 'object' || value === null || !('resendAvailableAt' in value)) return null
  // better-fetch revives ISO date strings in JSON responses into `Date`s.
  const field = value.resendAvailableAt
  if (!(field instanceof Date) && typeof field !== 'string') return null

  const date = new Date(field)
  return Number.isNaN(date.getTime()) ? null : date
}

export const requestOtp = async (email: string, type: OtpType): Promise<OtpRequestResult> => {
  const { data, error } = await authClient.emailOtp.sendVerificationOtp({ email, type })

  if (error) {
    const resendAvailableAt = error.code === OTP_RESEND_COOLDOWN && readResendAvailableAt(error)
    return resendAvailableAt
      ? { status: 'cooldown', resendAvailableAt }
      : { status: 'error', code: error.code }
  }

  return { status: 'sent', resendAvailableAt: readResendAvailableAt(data) ?? new Date() }
}
