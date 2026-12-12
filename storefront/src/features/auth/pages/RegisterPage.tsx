import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { ErrorBanner } from '../../../components/common/feedback'
import { TextField } from '../../../components/common/TextField'
import { safeNextPath } from '../../../utils/url'
import { AuthShell } from '../components/AuthShell'
import { passwordSchema } from '../passwordRules'
import { register as registerUser, selectIsAuthenticated } from '../slice'

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name is too long'),
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^(?:\+?91|0)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '')), 'Enter a valid 10-digit Indian mobile number'),
  password: passwordSchema,
})
type Values = z.infer<typeof schema>

export default function RegisterPage() {
  const dispatch = useAppDispatch()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const authenticated = useAppSelector(selectIsAuthenticated)
  const [banner, setBanner] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', phone: '', password: '' } })

  if (authenticated) return <Navigate to={next} replace />

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    const result = await dispatch(registerUser({ ...values, phone: values.phone || undefined }))
    if (registerUser.rejected.match(result)) {
      const failure = result.payload
      let shown = false
      for (const fe of failure?.fieldErrors ?? []) {
        if (fe.field === 'name' || fe.field === 'email' || fe.field === 'phone' || fe.field === 'password') {
          setError(fe.field, { message: fe.message })
          shown = true
        }
      }
      if (failure?.code === 'EMAIL_ALREADY_REGISTERED') {
        setError('email', { message: 'An account with this email already exists. Try signing in instead.' })
        shown = true
      }
      if (!shown) setBanner(failure?.message ?? 'Could not create your account. Please try again.')
    }
  })

  const query = params.get('next') ? `?next=${encodeURIComponent(next)}` : ''
  return (
    <AuthShell
      title="Create account"
      subtitle="Save your bag, track orders and check out faster."
      footer={
        <>
          Already have an account?{' '}
          <Link to={`/login${query}`} className="text-charcoal underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {banner ? <ErrorBanner message={banner} /> : null}
        <TextField label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField
          label="Mobile number (optional)"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters with an upper-case letter, a lower-case letter and a number."
          error={errors.password?.message}
          {...register('password')}
        />
        <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  )
}
