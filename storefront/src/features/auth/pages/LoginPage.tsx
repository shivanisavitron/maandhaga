import { zodResolver } from '@hookform/resolvers/zod'
import { lazy, Suspense, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { ErrorBanner } from '../../../components/common/feedback'
import { TextField } from '../../../components/common/TextField'
import { safeNextPath } from '../../../utils/url'
import { AuthShell } from '../components/AuthShell'
import { authActions, login, selectIsAuthenticated } from '../slice'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})
type Values = z.infer<typeof schema>

// Mock API mode only (`npm run dev:mock`): the constant is replaced at build time, so production bundles drop this import.
const DemoLoginHint = import.meta.env.MODE === 'mock' ? lazy(() => import('../../../mocks/DemoLoginHint')) : null

export default function LoginPage() {
  const dispatch = useAppDispatch()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const authenticated = useAppSelector(selectIsAuthenticated)
  const sessionExpired = useAppSelector((s) => s.auth.sessionExpired)
  const [banner, setBanner] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  if (authenticated) return <Navigate to={next} replace />

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    dispatch(authActions.clearExpiredNotice())
    const result = await dispatch(login(values))
    if (login.rejected.match(result)) {
      const failure = result.payload
      const email = failure?.fieldErrors.find((f) => f.field === 'email')
      const password = failure?.fieldErrors.find((f) => f.field === 'password')
      if (email) setError('email', { message: email.message })
      if (password) setError('password', { message: password.message })
      if (!email && !password) setBanner(failure?.message ?? 'Could not sign in. Please try again.')
    }
    // On success the auth state flips and this page redirects to `next`.
  })

  const query = params.get('next') ? `?next=${encodeURIComponent(next)}` : ''
  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back. Sign in to see your bag, wishlist and orders."
      footer={
        <>
          New to MAANDHAGA?{' '}
          <Link to={`/register${query}`} className="text-charcoal underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      {DemoLoginHint ? (
        <Suspense fallback={null}>
          <DemoLoginHint
            onFill={(email, password) => {
              setValue('email', email, { shouldValidate: true })
              setValue('password', password, { shouldValidate: true })
            }}
          />
        </Suspense>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {sessionExpired && !banner ? <ErrorBanner message="Your session has ended. Please sign in again." /> : null}
        {banner ? <ErrorBanner message={banner} /> : null}
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm text-muted underline underline-offset-4 hover:text-charcoal">
            Forgot your password?
          </Link>
        </div>
        <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  )
}
