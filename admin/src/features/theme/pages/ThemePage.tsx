import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { useToast } from '../../../app/hooks'
import { fieldErrorMap } from '../../../api/errors'
import { TextField } from '../../../components/common/fields'
import { Button, Card, ErrorBanner, Notice, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { settingsApi } from '../../settings/api'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { LoadError } from '../../settings/shared/LoadState'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { themeApi } from '../api'
import { ThemePreview } from '../components/ThemePreview'
import { draftRatios, isHex, normalisePalette, PAIRS, samePalette, TOKEN_INFO, TOKENS, type Palette, type Token } from '../contrast'

function defaultsFrom(groups: { settings: { key: string; defaultValue?: unknown }[] }[] | undefined): Palette | null {
  const item = groups?.flatMap((g) => g.settings).find((s) => s.key === 'theme.colors')
  const d = item?.defaultValue
  if (d && typeof d === 'object' && TOKENS.every((t) => typeof (d as Record<string, unknown>)[t] === 'string')) return d as Palette
  return null
}

function ColorRow({ token, value, error, onChange }: { token: Token; value: string; error?: string; onChange: (v: string) => void }) {
  const info = TOKEN_INFO[token]
  const valid = isHex(value)
  return (
    <div className="flex items-start gap-3">
      <input
        type="color"
        aria-label={`Pick ${info.label.toLowerCase()}`}
        value={valid ? value.trim().toLowerCase() : '#d8c3b0'}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="mt-6 h-10 w-14 shrink-0 cursor-pointer rounded-sm border border-nude bg-brand-white p-1"
      />
      <TextField
        label={info.label}
        hint={info.role}
        className="min-w-0 flex-1"
        value={value}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        error={error}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

export default function ThemePage() {
  useDocumentTitle('Theme')
  const toast = useToast()
  const theme = useApiQuery((signal) => themeApi.get(signal), 'theme')
  const defaults = useApiQuery((signal) => settingsApi.get(signal), 'settings-for-theme-defaults')
  const site = useApiQuery((signal) => themeApi.siteConfig(signal), 'site-config-preview')
  const [draft, setDraft] = useState<Palette | null>(null)
  const [saving, setSaving] = useState(false)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const saved = theme.data?.colors
  const current: Palette | null = draft ?? saved ?? null
  const dirty = Boolean(saved && draft && !samePalette(draft, saved))
  const defaultPalette = defaultsFrom(defaults.data?.groups)

  const localErrors = useMemo(() => {
    const out: Partial<Record<Token, string>> = {}
    if (!current) return out
    for (const t of TOKENS) if (!isHex(current[t])) out[t] = 'Use the format #RRGGBB, for example #252525'
    return out
  }, [current])
  const allValid = Object.keys(localErrors).length === 0

  function setToken(token: Token, value: string) {
    if (!current) return
    setDraft({ ...current, [token]: value })
    setServerErrors((prev) => {
      const { [token]: _removed, ...rest } = prev
      return rest
    })
  }

  async function save() {
    if (!current || !allValid) return
    setSaving(true)
    setFormError(null)
    setServerErrors({})
    try {
      const result = await themeApi.update(normalisePalette(current))
      theme.setData(result)
      setDraft(null)
      toast.success('Theme saved. The storefront uses the new colours now.')
    } catch (e) {
      const map = fieldErrorMap(e)
      const own = Object.fromEntries(Object.entries(map).filter(([k]) => (TOKENS as readonly string[]).includes(k)))
      setServerErrors(own)
      if (Object.keys(own).length === 0 || Object.keys(own).length < Object.keys(map).length) setFormError(cmsErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const min = theme.data?.contrast.minimumRecommended ?? 4.5
  const draftValues = current && allValid ? draftRatios(current) : null

  return (
    <>
      <PageHeader title="Theme" description="The five colours that paint the whole storefront. Change them, check the preview, then save." />
      {theme.error && !theme.data ? <LoadError error={theme.error} onRetry={theme.reload} /> : null}
      {theme.loading && !theme.data ? (
        <div className="grid gap-6 lg:grid-cols-2" aria-busy="true" role="status" aria-label="Loading theme">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      ) : null}
      {theme.data && current ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Card className="p-5 sm:p-6">
              <h2 className="font-serif text-2xl text-charcoal">Colours</h2>
              {formError ? (
                <div className="mt-4">
                  <ErrorBanner message={formError} />
                </div>
              ) : null}
              <div className="mt-5 space-y-4">
                {TOKENS.map((t) => (
                  <ColorRow key={t} token={t} value={current[t]} error={serverErrors[t] ?? localErrors[t]} onChange={(v) => setToken(t, v)} />
                ))}
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-nude/50 pt-4">
                {dirty ? <span className="mr-auto text-xs text-muted">Unsaved changes</span> : null}
                <Button
                  variant="ghost"
                  disabled={!defaultPalette || saving}
                  title={defaultPalette ? undefined : 'The default colours could not be loaded'}
                  onClick={() => defaultPalette && setDraft(defaultPalette)}
                >
                  Reset to defaults
                </Button>
                <Button variant="secondary" disabled={!dirty || saving} onClick={() => setDraft(null)}>
                  Discard changes
                </Button>
                <Button onClick={() => void save()} disabled={!dirty || !allValid} loading={saving}>
                  Save theme
                </Button>
              </div>
              <p className="mt-3 text-xs text-muted">Reset to defaults fills in the original palette; press Save theme to apply it.</p>
            </Card>

            <Card className="p-5 sm:p-6">
              <h2 className="font-serif text-2xl text-charcoal">Readability</h2>
              <p className="mt-1 text-sm text-muted">
                WCAG contrast ratios. Text below {min} to 1 is hard to read for many visitors.
              </p>
              {dirty ? (
                <div className="mt-3">
                  <Notice tone="warning">The server ratios below are for the saved colours. The draft column is an estimate until you save.</Notice>
                </div>
              ) : null}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <caption className="sr-only">Contrast ratios of the text colours</caption>
                  <thead>
                    <tr className="border-b border-nude/50 text-left text-xs uppercase tracking-wider text-muted">
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Combination
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Saved colours
                      </th>
                      {dirty ? (
                        <th scope="col" className="py-2 pr-4 font-medium">
                          Draft
                        </th>
                      ) : null}
                      <th scope="col" className="py-2 font-medium">
                        Result
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {PAIRS.map((p) => {
                      const savedRatio = theme.data?.contrast[p.id] ?? Number.NaN
                      const draftRatio = draftValues?.[p.id]
                      const shown = dirty ? draftRatio : savedRatio
                      const low = shown !== undefined && !Number.isNaN(shown) && shown < min
                      return (
                        <tr key={p.id} className="border-b border-nude/30 last:border-b-0">
                          <th scope="row" className="py-2.5 pr-4 text-left font-normal text-charcoal">
                            {p.label}
                          </th>
                          <td className={clsx('py-2.5 pr-4 tabular-nums', dirty && 'text-muted')}>{Number.isNaN(savedRatio) ? "–" : savedRatio.toFixed(2)}</td>
                          {dirty ? <td className="py-2.5 pr-4 tabular-nums">{draftRatio === undefined || Number.isNaN(draftRatio) ? '–' : draftRatio.toFixed(2)}</td> : null}
                          <td className="py-2.5">
                            {low ? (
                              <span className="text-danger">
                                Below {min}: low contrast
                              </span>
                            ) : (
                              <span className="text-success">Readable</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted">
                {theme.data.contrast.passesAA ? 'Charcoal text passes AA on white and beige for the saved colours.' : 'Charcoal text does not reach AA on white and beige for the saved colours.'}
              </p>
            </Card>
          </div>

          <div className="lg:sticky lg:top-6 lg:self-start">
            <Card className="p-5 sm:p-6">
              <h2 className="font-serif text-2xl text-charcoal">Live preview</h2>
              <p className="mb-4 mt-1 text-sm text-muted">A small mock of the storefront using the colours in the form.</p>
              <ThemePreview
                palette={current}
                brandName={site.data?.brand?.name ?? 'Your brand'}
                tagline={site.data?.brand?.tagline ?? 'Your tagline'}
                announcement={site.data?.announcement?.text || 'Announcement bar'}
              />
            </Card>
          </div>
        </div>
      ) : null}
    </>
  )
}
