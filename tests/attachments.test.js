import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanLiveUserText } from '../public/core.js'

const TEMP = mkdtempSync(join(tmpdir(), 'desk-attachments-test-'))
process.env.AGENT_DESKTOP_DATA_DIR = join(TEMP, 'data')

let extract

function makeZip(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, value] of Object.entries(entries)) {
    const data = Buffer.isBuffer(value) ? value : Buffer.from(value, 'utf8')
    const nameBuf = Buffer.from(name, 'utf8')
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(0, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, nameBuf, data)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(0, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const cd = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(Object.keys(entries).length, 8)
  eocd.writeUInt16LE(Object.keys(entries).length, 10)
  eocd.writeUInt32LE(cd.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, cd, eocd])
}

beforeAll(async () => {
  extract = await import('../server/extract')
})

afterAll(() => {
  try {
    rmSync(TEMP, { recursive: true, force: true })
  } catch {}
})

describe('document attachments', () => {
  test('extracts plain text and markdown files', () => {
    const doc = extract.saveDocumentAttachment({
      name: '需求说明.md',
      mediaType: 'text/markdown',
      dataBase64: Buffer.from('# 需求\n项目代号：NOVA-42\n', 'utf8').toString('base64'),
    })
    expect(doc.kind).toBe('text')
    expect(doc.ext).toBe('md')
    expect(doc.extracted).toBe(true)
    expect(doc.extractPath).toBeTruthy()
    const text = readFileSync(doc.extractPath, 'utf8')
    expect(text).toContain('项目代号：NOVA-42')
  })

  test('extracts docx paragraphs and tables', () => {
    const xml = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
      <w:p><w:r><w:t>需求文档标题</w:t></w:r></w:p>
      <w:p><w:r><w:t>项目代号：</w:t></w:r><w:r><w:t>ORBIT-7</w:t></w:r></w:p>
      <w:tbl><w:tr><w:tc><w:p><w:r><w:t>模块</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>负责人</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>登录</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>张三</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
    </w:body></w:document>`
    const buf = makeZip({ 'word/document.xml': xml })
    const doc = extract.saveDocumentAttachment({ name: '需求.docx', dataBase64: buf.toString('base64') })
    expect(doc.kind).toBe('docx')
    expect(doc.extracted).toBe(true)
    const text = readFileSync(doc.extractPath, 'utf8')
    expect(text).toContain('需求文档标题')
    expect(text).toContain('项目代号：ORBIT-7')
    expect(text).toContain('模块')
    expect(text).toContain('张三')
  })

  test('extracts xlsx sheets with shared strings and numbers', () => {
    const workbook = `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="需求清单" sheetId="1" r:id="rId1"/></sheets></workbook>`
    const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
    const shared = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>功能</t></si><si><t>优先级</t></si><si><t>附件上传</t></si><si><t>高</t></si></sst>`
    const sheet = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>42</v></c></row></sheetData></worksheet>`
    const buf = makeZip({
      'xl/workbook.xml': workbook,
      'xl/_rels/workbook.xml.rels': rels,
      'xl/sharedStrings.xml': shared,
      'xl/worksheets/sheet1.xml': sheet,
    })
    const doc = extract.saveDocumentAttachment({ name: '排期.xlsx', dataBase64: buf.toString('base64') })
    expect(doc.kind).toBe('xlsx')
    expect(doc.extracted).toBe(true)
    const text = readFileSync(doc.extractPath, 'utf8')
    expect(text).toContain('## 工作表: 需求清单')
    expect(text).toContain('功能\t优先级')
    expect(text).toContain('附件上传\t高\t42')
  })

  test('keeps PDF file without text extraction and includes a note', () => {
    const doc = extract.saveDocumentAttachment({ name: '说明.pdf', dataBase64: Buffer.from('%PDF-1.4 fake').toString('base64') })
    expect(doc.kind).toBe('pdf')
    expect(doc.extracted).toBe(false)
    expect(doc.extractPath).toBeUndefined()
    expect(doc.note).toContain('PDF')
    const context = extract.buildAttachmentContext([doc])
    expect(context).toContain('<agent-desktop-attachments>')
    expect(context).toContain('原始文件:')
    expect(context).toContain('说明.pdf')
  })

  test('rejects legacy office files with a clear message', () => {
    expect(() => extract.saveDocumentAttachment({ name: '旧表.xls', dataBase64: Buffer.from('x').toString('base64') })).toThrow(/旧版 \.xls/)
  })

  test('frontend strips attachment block and renders file tags', () => {
    const block = extract.buildAttachmentContext([
      { name: '需求文档.docx', size: 12595, ext: 'docx', kind: 'docx', path: 'C:\\data\\u\\a.docx', extractPath: 'C:\\data\\u\\a.txt', extracted: true, truncated: false },
      { name: '排期表.xlsx', size: 30720, ext: 'xlsx', kind: 'xlsx', path: 'C:\\data\\u\\b.xlsx', extractPath: 'C:\\data\\u\\b.txt', extracted: true, truncated: false },
    ])
    const cleaned = cleanLiveUserText(`${block}\n\n请总结这两份文档`)
    expect(cleaned.plain).toBe('请总结这两份文档')
    expect(cleaned.tags).toEqual([
      { kind: 'file', name: '需求文档.docx', size: '12 KB' },
      { kind: 'file', name: '排期表.xlsx', size: '30 KB' },
    ])
  })
})
