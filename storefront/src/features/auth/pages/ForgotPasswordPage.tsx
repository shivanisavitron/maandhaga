import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { authApi } from '../../../api/auth'
import { errorMessage, fieldErrorMap } from '../../../api/errors'
import { ErrorBanner, SuccessBanner } from '../../../components/common/feedback'
import { TextField } from '../../../components/common/TextField'
import { AuthShell } from '../components/AuthShell'

const schema = z.object({ email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address') })
type Values = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  const onSubmit = handleSubmit(async ({ email }) => {
    setBanner(null)
    try {
      await authApi.forgotPassword(email)
      setSentTo(email)
    } catch (e) {
      const fields = fieldErrorMap(e)
      if (fields.email) setError('email', { message: fields.email })
      else setBanner(errorMessage(e, 'Could not send the reset link. Please try again.'))
    }
  })

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Enter your email and we will send you a link to choose a new password."
      footer={
        <Link to="/login" className="text-charcoal underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {sentTo ? (
        <SuccessBanner>
          If an account exists for <strong>{sentTo}</strong>, a reset link is on its way. The link works for 30 minutes.
        </SuccessBanner>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {banner ? <ErrorBanner message={banner} /> : null}
          <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
            {isSubmitting ? 'Sending...' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
