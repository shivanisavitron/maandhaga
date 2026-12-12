import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { ApiError } from '../../../api/client'
import { errorMessage, fieldErrorMap } from '../../../api/errors'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { ErrorBanner, SuccessBanner } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { TextField } from '../../../components/common/TextField'
import { authActions } from '../../auth/slice'
import { accountApi } from '../api'
import { changePasswordSchema, profileSchema, toProfileRequest, type ChangePasswordValues, type ProfileValues } from '../profileSchemas'

type Banner = { kind: 'error' | 'success'; message: string } | null

function Notice({ banner }: { banner: Banner }) {
  if (!banner) return null
  return banner.kind === 'error' ? <ErrorBanner message={banner.message} /> : <SuccessBanner>{banner.message}</SuccessBanner>
}

function ProfileForm() {
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.auth.user)
  const [banner, setBanner] = useState<Banner>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: { name: user?.name ?? '', phone: user?.phone ?? '' } })

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      const body = toProfileRequest(values)
      const updated = await accountApi.updateProfile(body.name, body.phone)
      dispatch(authActions.userUpdated(updated))
      setBanner({ kind: 'success', message: 'Your details have been saved.' })
    } catch (e) {
      const fields = fieldErrorMap(e)
      if (fields.name) setError('name', { message: fields.name })
      if (fields.phone) setError('phone', { message: fields.phone })
      if (!fields.name && !fields.phone) setBanner({ kind: 'error', message: errorMessage(e, 'Could not save your details. Please try again.') })
    }
  })

  return (
    <section aria-labelledby="profile-heading">
      <h2 id="profile-heading" className="font-serif text-3xl text-charcoal">
        Your details
      </h2>
      <form onSubmit={onSubmit} noValidate aria-labelledby="profile-heading" className="mt-6 max-w-xl space-y-5">
        <Notice banner={banner} />
        <TextField label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField
          label="Email"
          type="email"
          value={user?.email ?? ''}
          readOnly
          autoComplete="email"
          hint="Your email address cannot be changed."
          className="[&_input]:bg-beige/50 [&_input]:text-muted"
        />
        <TextField
          label="Mobile number (optional)"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          hint="10-digit Indian mobile number"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <button type="submit" disabled={isSubmitting} className="btn btn-primary">
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </button>
      </form>
    </section>
  )
}

function PasswordForm() {
  const dispatch = useAppDispatch()
  const [banner, setBanner] = useState<Banner>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } })

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setBanner(null)
    try {
      const auth = await accountApi.changePassword(currentPassword, newPassword)
      // The server starts a fresh session for this browser (and ends the others): keep the new access token.
      dispatch(authActions.tokenRefreshed(auth))
      reset()
      setBanner({ kind: 'success', message: 'Your password has been changed. Your other devices have been signed out.' })
    } catch (e) {
      const fields = fieldErrorMap(e)
      if (e instanceof ApiError && e.code === 'INVALID_CURRENT_PASSWORD') setError('currentPassword', { message: 'Your current password is incorrect' })
      else if (fields.newPassword) setError('newPassword', { message: fields.newPassword })
      else if (fields.currentPassword) setError('currentPassword', { message: fields.currentPassword })
      else setBanner({ kind: 'error', message: errorMessage(e, 'Could not change your password. Please try again.') })
    }
  })

  return (
    <section aria-labelledby="password-heading" className="mt-16 border-t border-nude/60 pt-12">
      <h2 id="password-heading" className="font-serif text-3xl text-charcoal">
        Change password
      </h2>
      <form onSubmit={onSubmit} noValidate aria-labelledby="password-heading" className="mt-6 max-w-xl space-y-5">
        <Notice banner={banner} />
        <TextField label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters with an upper-case letter, a lower-case letter and a number."
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
        <button type="submit" disabled={isSubmitting} className="btn btn-outline">
          {isSubmitting ? 'Updating...' : 'Update password'}
        </button>
      </form>
    </section>
  )
}

export default function ProfilePage() {
  return (
    <>
      <Seo title="My profile" noindex />
      <ProfileForm />
      <PasswordForm />
      <p className="mt-16 text-sm text-muted">
        Looking for something you saved?{' '}
        <Link to="/wishlist" className="text-charcoal underline underline-offset-4">
          Go to your wishlist
        </Link>
      </p>
    </>
  )
}
