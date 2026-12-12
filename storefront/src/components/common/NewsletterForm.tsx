import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { errorMessage, fieldErrorMap } from '../../api/errors'
import { siteApi } from '../../api/site'
import { cn } from '../../utils/cn'
import { SuccessBanner } from './feedback'

const schema = z.object({ email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address') })
type Values = z.infer<typeof schema>

/** Newsletter sign-up (POST /newsletter/subscribe). `tone="dark"` is for the charcoal footer. */
export function NewsletterForm({ tone = 'light', className }: { tone?: 'light' | 'dark'; className?: string }) {
  const id = useId()
  const [done, setDone] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  const onSubmit = handleSubmit(async ({ email }) => {
    setServerError(null)
    try {
      const result = await siteApi.subscribe(email)
      setDone(result.message || 'Thank you for subscribing.')
      reset()
    } catch (e) {
      const fields = fieldErrorMap(e)
      if (fields.email) setError('email', { message: fields.email })
      else setServerError(errorMessage(e, 'Could not subscribe right now. Please try again.'))
    }
  })

  if (done) {
    return (
      <SuccessBanner className={cn(tone === 'dark' && 'bg-transparent', className)}>
        {done}
      </SuccessBanner>
    )
  }

  const dark = tone === 'dark'
  return (
    <form onSubmit={onSubmit} noValidate className={className} aria-label="Newsletter sign-up">
      <label htmlFor={id} className="sr-only">
        Email address
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={id}
          type="email"
          autoComplete="email"
          placeholder="Your email address"
          aria-invalid={errors.email ? 'true' : undefined}
          aria-describedby={errors.email ? `${id}-error` : undefined}
          className={cn('field-input flex-1', dark && 'border-muted bg-transparent text-brand-white placeholder:text-nude')}
          {...register('email')}
        />
        <button type="submit" disabled={isSubmitting} className={cn('btn', dark ? 'btn-light' : 'btn-primary')}>
          {isSubmitting ? 'Subscribing...' : 'Subscribe'}
        </button>
      </div>
      {errors.email ? (
        <p id={`${id}-error`} className={cn('field-error', dark && 'text-nude')}>
          {errors.email.message}
        </p>
      ) : null}
      {serverError ? (
        <p role="alert" className={cn('field-error', dark && 'text-nude')}>
          {serverError}
        </p>
      ) : null}
    </form>
  )
}
