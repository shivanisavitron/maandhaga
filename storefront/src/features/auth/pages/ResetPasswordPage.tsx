import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { authApi } from '../../../api/auth'
import { errorMessage, fieldErrorMap } from '../../../api/errors'
import { ApiError } from '../../../api/client'
import { ErrorBanner, SuccessBanner } from '../../../components/common/feedback'
import { TextField } from '../../../components/common/TextField'
import { AuthShell } from '../components/AuthShell'
import { passwordSchema } from '../passwordRules'

const schema = z
  .object({ newPassword: passwordSchema, confirm: z.string().min(1, 'Confirm your new password') })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'The passwords do not match' })
type Values = z.infer<typeof schema>

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const [done, setDone] = useState(false)
  const [banner, setBanner] = useState<{ message: string; expired: boolean } | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { newPassword: '', confirm: '' } })

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setBanner(null)
    try {
      await authApi.resetPassword(token, newPassword)
      setDone(true)
    } catch (e) {
      const fields = fieldErrorMap(e)
      if (fields.newPassword) setError('newPassword', { message: fields.newPassword })
      else if (e instanceof ApiError && e.code === 'INVALID_RESET_TOKEN') {
        setBanner({ message: 'This reset link is invalid, already used or has expired.', expired: true })
      } else setBanner({ message: errorMessage(e, 'Could not reset your password. Please try again.'), expired: false })
    }
  })

  const requestNew = (
    <Link to="/forgot-password" className="text-charcoal underline underline-offset-4">
      Request a new reset link
    </Link>
  )

  if (!token) {
    return (
      <AuthShell title="Reset password" footer={requestNew}>
        <ErrorBanner message="This page needs the link from your reset email. The link may be incomplete." />
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick something strong that you have not used elsewhere."
      footer={
        done ? undefined : banner?.expired ? (
          requestNew
        ) : (
          <Link to="/login" className="text-charcoal underline underline-offset-4">
            Back to sign in
          </Link>
        )
      }
    >
      {done ? (
        <div className="space-y-6">
          <SuccessBanner>Your password has been updated. You can sign in with it now.</SuccessBanner>
          <Link to="/login" className="btn btn-primary w-full">
            Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {banner ? <ErrorBanner message={banner.message} /> : null}
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters with an upper-case letter, a lower-case letter and a number."
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
            {isSubmitting ? 'Saving...' : 'Save new password'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
