import { createHash } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, ensureDir, isAllowedImageType, MAX_IMAGE_BASE64, type ImageAttachment } from './util'

const EXT_OF: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

export function uploadsDir(): string {
  return ensureDir(join(DATA_DIR, 'uploads'))
}

/** 校验并落盘，返回绝对路径 */
export function saveUpload(att: ImageAttachment): string {
  if (!isAllowedImageType(att.mediaType)) {
    throw new Error(`不支持的图片类型 ${att.mediaType}（支持 jpeg/png/gif/webp）`)
  }
  if (att.dataBase64.length > MAX_IMAGE_BASE64) {
    throw new Error(`图片超过 5MB 限制（当前 ${(att.dataBase64.length / 1024 / 1024).toFixed(1)}MB）`)
  }
  const buf = Buffer.from(att.dataBase64, 'base64')
  if (buf.length === 0) throw new Error('图片内容为空')
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16)
  const path = join(uploadsDir(), `${hash}.${EXT_OF[att.mediaType] ?? 'bin'}`)
  if (!existsSync(path)) writeFileSync(path, buf)
  return path
}

export function resolveUpload(name: string): string | null {
  if (!/^[0-9a-f]{16}\.(jpg|png|gif|webp)$/.test(name)) return null
  const path = join(uploadsDir(), name)
  return existsSync(path) ? path : null
}
