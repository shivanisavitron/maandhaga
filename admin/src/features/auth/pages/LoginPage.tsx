import { zodResolver } from '@hookform/resolvers/zod'
import { lazy, Suspense, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router-dom'
import { z } from 'zod'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { TextField } from '../../../components/common/fields'
import { Button, Notice } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { authActions, login } from '../slice'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Enter your password'),
})
type FormValues = z.infer<typeof schema>

// Demo logins, shown only in mock API mode (npm run dev:mock). The dynamic import sits behind a build-time constant, so
// production bundles contain neither the component nor the credentials.
const DemoLoginHint = import.meta.env.MODE === 'mock' ? lazy(() => import('../../../mocks/DemoLoginHint')) : null

/** Where to go after signing in: the page the guard bounced from (same-origin paths only), else the dashboard. */
function safeTarget(from: unknown): string {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/login') ? from : '/dashboard'
}

export default function LoginPage() {
  useDocumentTitle('Sign in')
  const dispatch = useAppDispatch()
  const location = useLocation()
  const status = useAppSelector((s) => s.auth.status)
  const expired = useAppSelector((s) => s.auth.sessionExpired)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  if (status === 'authenticated') {
    return <Navigate to={safeTarget((location.state as { from?: string } | null)?.from)} replace />
  }

  async function onSubmit(values: FormValues) {
    setFormError(null)
    dispatch(authActions.clearExpiredNotice())
    const result = await dispatch(login(values))
    if (login.rejected.match(result)) {
      setFormError(result.payload?.message ?? 'Could not sign in. Please try again.')
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-beige px-4 py-10">
      <div className="w-full max-w-md border border-nude/50 bg-brand-white p-8 shadow-sm sm:p-10">
        <h1 className="text-center font-serif text-3xl tracking-[0.3em] text-charcoal">MAANDHAGA</h1>
        <p className="mt-2 text-center text-xs uppercase tracking-widest text-muted">Admin Console</p>
        <div className="mx-auto my-6 h-px w-16 bg-nude" aria-hidden="true" />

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
        {expired ? (
          <div className="mb-5">
            <Notice tone="warning">Your session has ended. Please sign in again.</Notice>
          </div>
        ) : null}
        {formError ? (
          <p role="alert" className="mb-5 rounded-sm border border-danger/30 bg-danger/5 px-3 py-2.5 text-sm text-danger">
            {formError}
          </p>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <TextField label="Email" type="email" autoComplete="username" error={errors.email?.message} {...register('email')} />
          <TextField label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
          <Button type="submit" loading={isSubmitting} className="w-full">
            Sign in
          </Button>
        </form>
        <p className="mt-6 text-center text-xs text-muted">Staff accounts only. Customers sign in on the storefront.</p>
      </div>
    </main>
  )
}
