import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useToast } from '../../../app/hooks'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../../../components/common/fields'
import { ImageField } from '../../../components/common/ImageField'
import { Overlay } from '../../../components/common/Overlay'
import { Button, ErrorBanner } from '../../../components/common/ui'
import type { Category, CategoryInput } from '../../../types/catalog'
import { applyServerErrors, blankToNull } from '../../../utils/forms'
import { categoriesApi } from '../api'
import { descendantIds, toCategoryRows } from '../tree'

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'At most 120 characters'),
  slug: z.string().trim().max(140, 'At most 140 characters'),
  parentId: z.string(),
  description: z.string().max(5000, 'Too long'),
  imageUrl: z.string().max(500, 'At most 500 characters'),
  sortOrder: z.string().refine((v) => v.trim() === '' || /^\d+$/.test(v.trim()), 'Use a whole number, 0 or more'),
  active: z.boolean(),
  showOnHome: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const FIELDS = ['name', 'slug', 'parentId', 'description', 'imageUrl', 'sortOrder'] as const

function toCategoryInput(v: FormValues): CategoryInput {
  return {
    name: v.name.trim(),
    slug: blankToNull(v.slug),
    parentId: v.parentId ? Number(v.parentId) : null,
    imageUrl: blankToNull(v.imageUrl),
    description: blankToNull(v.description),
    sortOrder: v.sortOrder.trim() === '' ? null : Number(v.sortOrder),
    active: v.active,
    showOnHome: v.showOnHome,
  }
}

interface Props {
  open: boolean
  /** null = create. */
  category: Category | null
  all: Category[]
  onClose: () => void
  onSaved: () => void
}

function CategoryForm({ category, all, onClose, onSaved }: Omit<Props, 'open'>) {
  const toast = useToast()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category?.name ?? '',
      slug: category?.slug ?? '',
      parentId: category?.parentId ? String(category.parentId) : '',
      description: category?.description ?? '',
      imageUrl: category?.imageUrl ?? '',
      sortOrder: category ? String(category.sortOrder) : '',
      active: category?.active ?? true,
      showOnHome: category?.showOnHome ?? false,
    },
  })

  const blocked = category ? descendantIds(all, category.id) : new Set<number>()
  const parents = toCategoryRows(all).filter((c) => !blocked.has(c.id))

  async function onSubmit(values: FormValues) {
    setFormError(null)
    try {
      if (category) await categoriesApi.update(category.id, toCategoryInput(values))
      else await categoriesApi.create(toCategoryInput(values))
      toast.success(category ? 'Category updated.' : 'Category created.')
      onSaved()
      onClose()
    } catch (e) {
      setFormError(applyServerErrors(e, setError, FIELDS, { SLUG_TAKEN: 'slug', INVALID_PARENT: 'parentId' }))
    }
  }

  return (
    <>
      <form id="category-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {formError ? <ErrorBanner message={formError} /> : null}
        <TextField label="Name" required error={errors.name?.message} {...register('name')} />
        <TextField label="Slug" hint="Used in the page address. Leave blank to generate it from the name." error={errors.slug?.message} {...register('slug')} />
        <SelectField label="Parent category" error={errors.parentId?.message} {...register('parentId')}>
          <option value="">None (top level)</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {`${'– '.repeat(p.depth)}${p.name}`}
            </option>
          ))}
        </SelectField>
        <TextAreaField label="Description" rows={3} error={errors.description?.message} {...register('description')} />
        <ImageField label="Category image" value={watch('imageUrl')} onChange={(url) => setValue('imageUrl', url, { shouldDirty: true })} error={errors.imageUrl?.message} />
        <TextField label="Sort order" inputMode="numeric" hint="Lower numbers come first." error={errors.sortOrder?.message} {...register('sortOrder')} />
        <div className="space-y-3">
          <CheckboxField label="Active" hint="Inactive categories are hidden from the storefront." {...register('active')} />
          <CheckboxField label="Show on the home page" {...register('showOnHome')} />
        </div>
      </form>
      <div className="mt-6 flex justify-end gap-2 border-t border-nude/50 pt-4">
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" form="category-form" loading={isSubmitting}>
          {category ? 'Save changes' : 'Create category'}
        </Button>
      </div>
    </>
  )
}

export function CategoryFormDialog({ open, category, all, onClose, onSaved }: Props) {
  return (
    <Overlay open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'}>
      <CategoryForm category={category} all={all} onClose={onClose} onSaved={onSaved} />
    </Overlay>
  )
}
