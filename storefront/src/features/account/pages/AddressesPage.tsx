import { useState } from 'react'
import { useAppSelector } from '../../../app/hooks'
import { EmptyState, ErrorBanner, Skeleton, SuccessBanner } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import type { Address } from '../../../types/checkout'
import { formatAddressLines } from '../../checkout/addressFormat'
import { accountApi } from '../api'
import { addressErrorMessage } from '../addressErrors'
import { AddressEditor } from '../components/AddressEditor'
import { Modal } from '../components/Modal'

const MAX_ADDRESSES = 20

type Editing = { mode: 'add' } | { mode: 'edit'; address: Address } | null

export default function AddressesPage() {
  const user = useAppSelector((s) => s.auth.user)
  const { data, error, loading, reload } = useAsync((signal) => accountApi.addresses(signal), [])
  const [editing, setEditing] = useState<Editing>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<Address | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const list = data ?? []
  const atLimit = list.length >= MAX_ADDRESSES

  const saved = (message: string) => {
    setEditing(null)
    setActionError(null)
    setNotice(message)
    reload()
  }

  const makeDefault = async (a: Address) => {
    setNotice(null)
    setActionError(null)
    setBusyId(a.id)
    try {
      await accountApi.setDefaultAddress(a.id)
      setNotice('Your default address has been updated.')
    } catch (e) {
      setActionError(addressErrorMessage(e))
    } finally {
      setBusyId(null)
      reload()
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteError(null)
    setBusyId(deleting.id)
    try {
      await accountApi.deleteAddress(deleting.id)
      setDeleting(null)
      setNotice('The address has been deleted.')
      reload()
    } catch (e) {
      setDeleteError(addressErrorMessage(e))
      reload()
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <Seo title="My addresses" noindex />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-serif text-3xl text-charcoal">Saved addresses</h2>
        {data && !editing && !atLimit ? (
          <button type="button" className="btn btn-outline" onClick={() => { setNotice(null); setEditing({ mode: 'add' }) }}>
            Add a new address
          </button>
        ) : null}
      </div>

      <div className="mt-8 space-y-6" aria-live="polite">
        {notice ? <SuccessBanner>{notice}</SuccessBanner> : null}
        {actionError ? <ErrorBanner message={actionError} /> : null}
      </div>

      {editing ? (
        <div className="mt-6">
          <AddressEditor
            key={editing.mode === 'edit' ? editing.address.id : 'new'}
            address={editing.mode === 'edit' ? editing.address : undefined}
            firstAddress={list.length === 0}
            defaultName={user?.name}
            defaultPhone={user?.phone}
            onSaved={() => saved(editing.mode === 'edit' ? 'Your address has been updated.' : 'Your address has been saved.')}
            onCancel={() => setEditing(null)}
          />
        </div>
      ) : null}

      <div className="mt-8">
        {error && !data ? (
          <ErrorBanner message={addressErrorMessage(error)} onRetry={reload} />
        ) : loading && !data ? (
          <div role="status" aria-label="Loading your addresses" className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : data && list.length === 0 ? (
          editing ? null : (
            <EmptyState
              title="No saved addresses yet"
              message="Add a delivery address once and check out faster next time."
              action={{ label: 'Add an address', onClick: () => setEditing({ mode: 'add' }) }}
            />
          )
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {list.map((a) => (
              <li key={a.id} className="flex flex-col border border-nude p-5 text-sm">
                <p className="font-medium text-charcoal">
                  {a.fullName}
                  <span className="ml-2 text-xs font-normal uppercase tracking-wide text-muted">{a.type.toLowerCase()}</span>
                  {a.isDefault ? <span className="ml-2 border border-charcoal px-2 py-0.5 text-xs font-normal uppercase tracking-wide text-charcoal">Default</span> : null}
                </p>
                <p className="mt-2 text-muted">{formatAddressLines(a)}</p>
                <p className="mt-1 text-muted">Mobile {a.phone}</p>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 pt-1">
                  <button
                    type="button"
                    className="text-charcoal underline underline-offset-4 hover:no-underline"
                    aria-label={`Edit address of ${a.fullName}, ${a.line1}`}
                    onClick={() => { setNotice(null); setEditing({ mode: 'edit', address: a }) }}
                  >
                    Edit
                  </button>
                  {a.isDefault ? null : (
                    <button
                      type="button"
                      className="text-charcoal underline underline-offset-4 hover:no-underline disabled:opacity-40"
                      aria-label={`Make the address of ${a.fullName}, ${a.line1} the default`}
                      disabled={busyId === a.id}
                      onClick={() => void makeDefault(a)}
                    >
                      Make default
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-danger underline underline-offset-4 hover:no-underline"
                    aria-label={`Delete address of ${a.fullName}, ${a.line1}`}
                    onClick={() => { setDeleteError(null); setDeleting(a) }}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {atLimit ? <p className="mt-6 text-sm text-muted">You have saved the maximum of {MAX_ADDRESSES} addresses. Delete one to add another.</p> : null}
      </div>

      <Modal open={deleting !== null} onClose={() => setDeleting(null)} title="Delete this address?" busy={busyId !== null && deleting !== null}>
        {deleting ? (
          <div className="space-y-5">
            <p className="text-sm text-muted">
              {deleting.fullName}, {formatAddressLines(deleting)}
            </p>
            <p className="text-sm text-muted">Orders you have already placed keep their delivery address.</p>
            {deleteError ? <ErrorBanner message={deleteError} /> : null}
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" data-autofocus disabled={busyId !== null} onClick={() => void confirmDelete()}>
                {busyId !== null ? 'Deleting...' : 'Delete address'}
              </button>
              <button type="button" className="btn btn-outline" disabled={busyId !== null} onClick={() => setDeleting(null)}>
                Keep address
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  )
}
