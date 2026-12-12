/** Media library (docs/api/catalog.md) and the /media/* file route the browser loads uploaded images from. */
import { bypass, http, HttpResponse } from 'msw'
import { badRequest, conflict, notFound } from '../errors'
import { created, pageOf, route } from '../mockHttp'
import { storeUpload, uploadedBytes } from '../mediaStore'
import { blankToUndefined } from '../util'
import { urlUsed } from './catalog'

export const mediaHandlers = [
  route('get', '/admin/media', 'admin', (ctx) => {
    const { page, size } = ctx.paging(24)
    const rows = [...ctx.db.media].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    return pageOf(rows, page, size)
  }),

  route('post', '/admin/media', 'admin', async (ctx) => {
    const form = await ctx.form()
    const file = form.get('file')
    if (!file || typeof file === 'string') throw badRequest('IMAGE_EMPTY', 'Choose an image to upload.')
    const alt = blankToUndefined(form.get('altText'))
    if (alt && alt.length > 255) throw badRequest('VALIDATION_FAILED', 'The alt text is too long.')
    return created(await storeUpload(ctx.db, file, 'library', alt))
  }),

  route('delete', '/admin/media/:id', 'admin', (ctx) => {
    const asset = ctx.db.media.find((m) => m.id === ctx.id())
    if (!asset) throw notFound('MEDIA_NOT_FOUND', 'Media asset not found.')
    if (urlUsed(ctx.db, asset.url)) throw conflict('MEDIA_IN_USE', 'This image is still used by a product, category, banner, collection, testimonial or setting.')
    ctx.db.media = ctx.db.media.filter((m) => m.id !== asset.id)
    uploadedBytes.delete(asset.url)
    return null
  }),
]

/** Serves uploaded images from memory; after a reload (bytes gone) the browser gets a placeholder picture instead. */
export const mediaFileHandler = http.get('/media/*', async ({ request }) => {
  const stored = uploadedBytes.get(new URL(request.url).pathname)
  if (stored) return new HttpResponse(stored.data, { headers: { 'Content-Type': stored.type, 'Cache-Control': 'no-store' } })
  const fallback = await fetch(bypass('/placeholders/product-1.svg'))
  return new HttpResponse(await fallback.text(), { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } })
})
