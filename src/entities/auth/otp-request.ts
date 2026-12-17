import { z } from 'zod'

import { authClient } from '~/shared/auth'

const OTP_RESEND_COOLDOWN = 'OTP_RESEND_COOLDOWN'

type OtpType = 'sign-in' | 'email-verification'

export type OtpRequestResult =
  /** `cooldown`: a code was sent recently; nothing new was sent. */
  | { status: 'sent' | 'cooldown'; resendAvailableAt: Date }
  | { status: 'error'; code: string | undefined }

// better-fetch revives ISO date strings in JSON responses into `Date`s, so accept both.
const resendAvailableAtSchema = z.object({
  resendAvailableAt: z.union([z.date(), z.iso.datetime({ offset: true }).pipe(z.coerce.date())]),
})

const readResendAvailableAt = (value: unknown) => {
  const result = resendAvailableAtSchema.safeParse(value)
  return result.success ? result.data.resendAvailableAt : null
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
