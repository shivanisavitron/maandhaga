/**
 * Uploaded files. The bytes live in memory only (a reload keeps the library rows but serves a placeholder instead of the
 * picture), the rows live in the mock database. Mirrors the server rules: JPEG/PNG/WebP/GIF, 1 byte to 5 MB.
 */
import type { MediaAsset } from '../types/catalog'
import type { Db } from './db'
import { iso } from './domain'
import { badRequest } from './errors'
import { nextId } from './ids'
import { randomHex } from './util'

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
const MAX_BYTES = 5 * 1024 * 1024

export const uploadedBytes = new Map<string, { type: string; data: ArrayBuffer }>()

async function dimensions(file: File): Promise<{ width?: number; height?: number }> {
  try {
    if (typeof createImageBitmap !== 'function') return {}
    const bitmap = await createImageBitmap(file)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return size
  } catch {
    return {}
  }
}

export async function storeUpload(db: Db, file: File, folder: string, altText?: string): Promise<MediaAsset> {
  if (file.size === 0) throw badRequest('IMAGE_EMPTY', 'The image is empty.')
  const extension = EXTENSIONS[file.type]
  if (!extension) throw badRequest('IMAGE_INVALID_TYPE', 'Only JPEG, PNG, WebP and GIF images are accepted.')
  if (file.size > MAX_BYTES) throw badRequest('IMAGE_TOO_LARGE', 'Images can be at most 5 MB.')
  const url = `/media/${folder}/${randomHex(32)}.${extension}`
  uploadedBytes.set(url, { type: file.type, data: await file.arrayBuffer() })
  const asset: MediaAsset = {
    id: nextId(db, 'media'),
    url,
    storage: 'LOCAL',
    originalFilename: file.name || undefined,
    contentType: file.type,
    sizeBytes: file.size,
    ...(await dimensions(file)),
    altText,
    createdAt: iso(),
  }
  db.media.push(asset)
  return asset
}
