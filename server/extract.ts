// Local document extraction for chat attachments (no external runtime dependencies).
// Supported: plain text/code/markdown/csv/json/xml/html, DOCX, XLSX and PDF (saved as-is).

import { createHash } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { join } from 'node:path'
import { MAX_DOCUMENT_BYTES, type FileAttachment } from './util'
import { uploadsDir } from './uploads'

export const MAX_EXTRACT_CHARS = 300_000
export const ATTACHMENT_BLOCK_OPEN = '<agent-desktop-attachments>'
export const ATTACHMENT_BLOCK_CLOSE = '</agent-desktop-attachments>'

const TEXT_EXTENSIONS = new Set([
  'md', 'markdown', 'txt', 'text', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'xml', 'html', 'htm',
  'log', 'ini', 'toml', 'sql', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'go', 'rs', 'cs',
  'c', 'cpp', 'h', 'hpp', 'sh', 'ps1', 'bat', 'cmd', 'css', 'scss', 'less', 'vue', 'rb', 'php', 'kt',
  'swift', 'gradle', 'properties', 'rst', 'org',
])

const DOCUMENT_KINDS: Record<string, 'text' | 'docx' | 'xlsx' | 'pdf'> = {
  ...Object.fromEntries([...TEXT_EXTENSIONS].map((ext) => [ext, 'text' as const])),
  docx: 'docx',
  xlsx: 'xlsx',
  pdf: 'pdf',
}

const LEGACY_OFFICE: Record<string, string> = {
  doc: 'docx',
  xls: 'xlsx',
}

export function documentExtensionOf(name: string): string {
  const match = /\.([a-zA-Z0-9]+)$/.exec(String(name || '').trim())
  return match ? match[1].toLowerCase() : ''
}

export function isAllowedDocumentName(name: string): boolean {
  return documentExtensionOf(name) in DOCUMENT_KINDS
}

export interface SavedDocument {
  name: string
  size: number
  ext: string
  kind: 'text' | 'docx' | 'xlsx' | 'pdf'
  path: string
  extractPath?: string
  extracted: boolean
  truncated: boolean
  note?: string
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16))
      } catch {
        return ''
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10))
      } catch {
        return ''
      }
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function decodeTextBuffer(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le')
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    try {
      return new TextDecoder('utf-16be').decode(buf.subarray(2))
    } catch {}
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buf)
    return text.replace(/^\uFEFF/, '')
  } catch {}
  try {
    return new TextDecoder('gbk').decode(buf)
  } catch {}
  return buf.toString('utf8').replace(/^\uFEFF/, '')
}

// ---------------------------------------------------------------------------
// Minimal ZIP reader (stored + deflate), enough for DOCX/XLSX packages.
// ---------------------------------------------------------------------------

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  localOffset: number
}

function readZipEntries(buf: Buffer): Map<string, ZipEntry> {
  const min = Math.max(0, buf.length - 65_557)
  let eocd = -1
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('不是有效的 Office 文件（ZIP 结构损坏）')
  const count = buf.readUInt16LE(eocd + 10)
  const centralOffset = buf.readUInt32LE(eocd + 16)
  if (count === 0xffff || centralOffset === 0xffffffff) throw new Error('暂不支持 ZIP64 格式的 Office 文件')
  const entries = new Map<string, ZipEntry>()
  let p = centralOffset
  for (let i = 0; i < count && p + 46 <= buf.length; i += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break
    const method = buf.readUInt16LE(p + 10)
    const compressedSize = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const localOffset = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen).replace(/\\/g, '/')
    entries.set(name, { name, method, compressedSize, localOffset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function readZipEntry(buf: Buffer, entries: Map<string, ZipEntry>, name: string): Buffer | null {
  const entry = entries.get(name)
  if (!entry) return null
  if (entry.localOffset + 30 > buf.length || buf.readUInt32LE(entry.localOffset) !== 0x04034b50) {
    throw new Error(`Office 文件内部条目损坏: ${name}`)
  }
  const nameLen = buf.readUInt16LE(entry.localOffset + 26)
  const extraLen = buf.readUInt16LE(entry.localOffset + 28)
  const start = entry.localOffset + 30 + nameLen + extraLen
  const data = buf.subarray(start, start + entry.compressedSize)
  if (entry.method === 0) return Buffer.from(data)
  if (entry.method === 8) return inflateRawSync(data)
  throw new Error(`Office 文件使用了不支持的压缩方式 (${entry.method})`)
}

function readZipText(buf: Buffer, entries: Map<string, ZipEntry>, name: string): string | null {
  const raw = readZipEntry(buf, entries, name)
  return raw ? raw.toString('utf8') : null
}

// ---------------------------------------------------------------------------
// DOCX
// ---------------------------------------------------------------------------

export function extractDocxText(buf: Buffer): string {
  const entries = readZipEntries(buf)
  const xml = readZipText(buf, entries, 'word/document.xml')
  if (!xml) throw new Error('不是有效的 DOCX 文件（缺少 word/document.xml）')
  let text = xml
    .replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/g, '')
    .replace(/<w:delText\b[^>]*>[\s\S]*?<\/w:delText>/g, '')
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<w:cr\b[^>]*\/>/g, '\n')
    .replace(/<\/w:tc>/g, '\t')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
  text = decodeXml(text)
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text
}

// ---------------------------------------------------------------------------
// XLSX
// ---------------------------------------------------------------------------

function xmlAttr(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)
  return match ? decodeXml(match[1]) : undefined
}

function colIndexFromRef(ref: string | undefined): number | undefined {
  const match = /^([A-Za-z]+)\d*$/.exec(String(ref || '').trim())
  if (!match) return undefined
  let index = 0
  for (const ch of match[1].toUpperCase()) index = index * 26 + (ch.charCodeAt(0) - 64)
  return index - 1
}

function stripCellText(value: string): string {
  return value.replace(/[\t\r\n]+/g, ' ').trim()
}

export function extractXlsxText(buf: Buffer): string {
  const entries = readZipEntries(buf)
  const workbookXml = readZipText(buf, entries, 'xl/workbook.xml')
  if (!workbookXml) throw new Error('不是有效的 XLSX 文件（缺少 xl/workbook.xml）')
  const relsXml = readZipText(buf, entries, 'xl/_rels/workbook.xml.rels') || ''

  const rels = new Map<string, string>()
  const relPattern = /<Relationship\b[^>]*>/g
  let relMatch: RegExpExecArray | null
  while ((relMatch = relPattern.exec(relsXml))) {
    const tag = relMatch[0]
    const id = xmlAttr(tag, 'Id')
    const target = xmlAttr(tag, 'Target')
    if (id && target) rels.set(id, target)
  }

  const sheets: Array<{ name: string; target: string }> = []
  const sheetPattern = /<sheet\b[^>]*>/g
  let sheetMatch: RegExpExecArray | null
  while ((sheetMatch = sheetPattern.exec(workbookXml))) {
    const tag = sheetMatch[0]
    const name = xmlAttr(tag, 'name') || `Sheet${sheets.length + 1}`
    const rid = xmlAttr(tag, 'r:id') || xmlAttr(tag, 'id')
    if (rid && rels.has(rid)) sheets.push({ name, target: rels.get(rid)! })
  }
  if (!sheets.length) {
    for (const key of entries.keys()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/.test(key)) sheets.push({ name: key.split('/').pop()!.replace('.xml', ''), target: key.replace(/^xl\//, '') })
    }
  }

  const sharedStrings: string[] = []
  const sharedXml = readZipText(buf, entries, 'xl/sharedStrings.xml')
  if (sharedXml) {
    const siPattern = /<si\b[^>]*>([\s\S]*?)<\/si>/g
    let siMatch: RegExpExecArray | null
    while ((siMatch = siPattern.exec(sharedXml))) {
      const inner = siMatch[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
      let text = ''
      const tPattern = /<t\b[^>]*>([\s\S]*?)<\/t>/g
      let tMatch: RegExpExecArray | null
      while ((tMatch = tPattern.exec(inner))) text += decodeXml(tMatch[1])
      sharedStrings.push(text)
    }
  }

  const MAX_ROWS = 5000
  const MAX_COLS = 120
  let truncated = false
  const out: string[] = []

  for (const sheet of sheets) {
    const target = sheet.target.startsWith('/')
      ? sheet.target.slice(1)
      : posix.normalize(posix.join('xl', sheet.target))
    const sheetXml = readZipText(buf, entries, target) || readZipText(buf, entries, `xl/${target}`)
    if (!sheetXml) continue
    out.push(`## 工作表: ${sheet.name}`)
    const rows: Array<{ index: number; cells: string[] }> = []
    const rowPattern = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g
    let rowMatch: RegExpExecArray | null
    let fallbackRow = 0
    while ((rowMatch = rowPattern.exec(sheetXml))) {
      const rowTagMatch = /^<row\b[^>]*>/.exec(rowMatch[0])
      const rowTag = rowTagMatch ? rowTagMatch[0] : ''
      const rowNumber = Number(xmlAttr(rowTag, 'r')) || fallbackRow + 1
      fallbackRow = rowNumber
      if (rowNumber > MAX_ROWS) {
        truncated = true
        break
      }
      const content = rowMatch[1] || ''
      if (!content) continue
      const cells: string[] = []
      let colCursor = 0
      const cellPattern = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
      let cellMatch: RegExpExecArray | null
      while ((cellMatch = cellPattern.exec(content))) {
        const attrs = `<c ${cellMatch[1]}>`
        const inner = cellMatch[2] || ''
        const ref = xmlAttr(attrs, 'r')
        const colIndex = colIndexFromRef(ref) ?? colCursor
        colCursor = colIndex + 1
        const type = xmlAttr(attrs, 't') || ''
        let value = ''
        if (type === 'inlineStr') {
          let text = ''
          const tPattern = /<t\b[^>]*>([\s\S]*?)<\/t>/g
          let tMatch: RegExpExecArray | null
          while ((tMatch = tPattern.exec(inner))) text += decodeXml(tMatch[1])
          value = text
        } else {
          const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner)
          const raw = vMatch ? decodeXml(vMatch[1]) : ''
          if (type === 's') value = sharedStrings[Number(raw)] ?? ''
          else if (type === 'b') value = raw === '1' ? 'TRUE' : raw === '0' ? 'FALSE' : raw
          else value = raw
        }
        value = stripCellText(value)
        if (colIndex >= MAX_COLS) {
          truncated = true
          continue
        }
        while (cells.length < colIndex) cells.push('')
        cells[colIndex] = value
      }
      if (cells.some(Boolean)) rows.push({ index: rowNumber, cells })
    }
    rows.sort((a, b) => a.index - b.index)
    for (const row of rows) {
      out.push(row.cells.join('\t').replace(/\t+$/g, ''))
      if (out.join('\n').length > MAX_EXTRACT_CHARS) {
        truncated = true
        break
      }
    }
    if (truncated) break
  }

  if (out.length === 0) return ''
  return out.join('\n').trim()
}

// ---------------------------------------------------------------------------
// Save + extract
// ---------------------------------------------------------------------------

export function saveDocumentAttachment(att: FileAttachment): SavedDocument {
  const name = String(att.name || 'file').trim() || 'file'
  const ext = documentExtensionOf(name)
  if (!(ext in DOCUMENT_KINDS)) {
    if (ext in LEGACY_OFFICE) {
      throw new Error(`暂不支持旧版 .${ext} 文件，请另存为 .${LEGACY_OFFICE[ext]} 或 .csv 后再添加（${name}）`)
    }
    throw new Error(`不支持的文件类型 .${ext || '无扩展名'}（${name}）；支持 md/txt/csv/json/yaml/xml/html/docx/xlsx/pdf 等`)
  }
  const buf = Buffer.from(String(att.dataBase64 || ''), 'base64')
  if (buf.length === 0) throw new Error(`文件内容为空（${name}）`)
  if (buf.length > MAX_DOCUMENT_BYTES) {
    throw new Error(`文件超过 20MB 限制（${name}，${formatBytes(buf.length)}）`)
  }
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16)
  const dir = uploadsDir()
  const path = join(dir, `${hash}.${ext}`)
  if (!existsSync(path)) writeFileSync(path, buf)

  const kind = DOCUMENT_KINDS[ext]
  const doc: SavedDocument = { name, size: buf.length, ext, kind, path, extracted: false, truncated: false }

  try {
    let text = ''
    let truncated = false
    if (kind === 'text') {
      text = decodeTextBuffer(buf)
      if (text.length > MAX_EXTRACT_CHARS) {
        text = text.slice(0, MAX_EXTRACT_CHARS)
        truncated = true
      }
    } else if (kind === 'docx') {
      text = extractDocxText(buf)
      if (text.length > MAX_EXTRACT_CHARS) {
        text = text.slice(0, MAX_EXTRACT_CHARS)
        truncated = true
      }
    } else if (kind === 'xlsx') {
      text = extractXlsxText(buf)
      if (text.length > MAX_EXTRACT_CHARS) {
        text = text.slice(0, MAX_EXTRACT_CHARS)
        truncated = true
      }
    } else {
      doc.note = 'PDF 文件未在服务端提取文本，请直接读取原始文件'
    }

    if (text.trim()) {
      const extractPath = join(dir, `${hash}.extracted.txt`)
      const body = `# 附件: ${name}\n# 类型: ${ext}，原始大小: ${formatBytes(buf.length)}${truncated ? `，已截断到前 ${MAX_EXTRACT_CHARS} 字符` : ''}\n\n${text.trim()}\n`
      if (!existsSync(extractPath)) writeFileSync(extractPath, body, 'utf8')
      doc.extracted = true
      doc.extractPath = extractPath
      doc.truncated = truncated
    } else if (kind !== 'pdf') {
      doc.note = '未提取到文本内容，请直接读取原始文件'
    }
  } catch (error) {
    doc.note = `自动提取文本失败（${error instanceof Error ? error.message : String(error)}），请直接读取原始文件`
  }

  return doc
}

export function buildAttachmentContext(files: SavedDocument[]): string {
  const lines = [
    ATTACHMENT_BLOCK_OPEN,
    '用户随消息上传了以下本地文件附件。请先使用文件读取工具查看附件内容（有“提取文本”时优先读取该文本文件；PDF 等未提取文本的类型请读取原始文件），再结合用户请求回答。',
  ]
  files.forEach((file, index) => {
    lines.push(`[附件 ${index + 1}] ${file.name} (${formatBytes(file.size)})`)
    lines.push(`原始文件: ${file.path}`)
    if (file.extractPath) lines.push(`提取文本: ${file.extractPath}${file.truncated ? '（内容较长，已截断）' : ''}`)
    if (file.note) lines.push(`说明: ${file.note}`)
  })
  lines.push(ATTACHMENT_BLOCK_CLOSE)
  return lines.join('\n')
}
