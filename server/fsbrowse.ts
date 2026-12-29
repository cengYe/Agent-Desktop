// Local directory listing + git branch helpers (adapted from Anyplane, MIT).

import { existsSync, readdirSync, readFileSync, statSync, type Dirent } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { errorMessage } from './util'

export interface GitInfo {
  branch?: string
  worktreeOf?: string
}

function readHeadBranch(gitdir: string): string | undefined {
  try {
    const head = readFileSync(join(gitdir, 'HEAD'), 'utf8').trim()
    if (head.startsWith('ref:')) return head.split('/').pop() ?? head
    return head.slice(0, 7)
  } catch {
    return undefined
  }
}

export function readGitInfo(cwd: string): GitInfo | undefined {
  try {
    if (statSync(join(cwd, '.git')).isDirectory()) {
      return { branch: readHeadBranch(join(cwd, '.git')) }
    }
    const ptr = readFileSync(join(cwd, '.git'), 'utf8').trim()
    if (!ptr.startsWith('gitdir:')) return undefined
    const gitdir = resolve(cwd, ptr.slice(7).trim())
    const info: GitInfo = { branch: readHeadBranch(gitdir) }
    const norm = gitdir.replaceAll('\\', '/')
    const m = /^(.*)\/worktrees\/[^/]+\/?$/.exec(norm)
    if (m && !m[1]!.includes('/.git/modules/')) {
      const common = m[1]!
      if (common.endsWith('/.git')) info.worktreeOf = common.slice(0, -'/.git'.length)
      else if (common.endsWith('.git')) info.worktreeOf = common
    }
    return info
  } catch {
    return undefined
  }
}

export class FsBrowseError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

function mapError(e: unknown, target: string): FsBrowseError {
  const code = (e as NodeJS.ErrnoException)?.code
  if (code === 'ENOENT') return new FsBrowseError(400, `路径不存在: ${target}`)
  if (code === 'ENOTDIR') return new FsBrowseError(400, `不是目录: ${target}`)
  if (code === 'EPERM' || code === 'EACCES') return new FsBrowseError(403, `无法访问（权限不足）: ${target}`)
  return new FsBrowseError(500, `读取失败: ${errorMessage(e)}`)
}

function roots(home: string): Array<{ name: string; path: string }> {
  const entries: Array<{ name: string; path: string }> = []
  if (process.platform === 'win32') {
    for (let c = 65; c <= 90; c++) {
      const drive = `${String.fromCharCode(c)}:\\`
      try {
        if (existsSync(drive)) entries.push({ name: drive, path: drive })
      } catch {}
    }
  } else {
    entries.push({ name: '/', path: '/' })
  }
  if (home) entries.push({ name: '~', path: home })
  return entries
}

const SYSTEM_DIR_NAMES = new Set(
  [
    '$recycle.bin',
    'recycler',
    'config.msi',
    'system volume information',
    'deliveryoptimization',
    '360recyclebin',
    'recovery',
    'documents and settings',
  ].map((n) => n.toLowerCase()),
)

function shouldHideDirEntry(target: string, name: string): boolean {
  const isDriveRoot = /^[A-Za-z]:[\\/]$/.test(target) || target === '/'
  return isDriveRoot && SYSTEM_DIR_NAMES.has(name.toLowerCase())
}

export function listDirectories(target: string) {
  const home = homedir()
  if (!target) return { path: '', parent: null, entries: roots(home), home }
  let isDir: boolean
  try {
    isDir = statSync(target).isDirectory()
  } catch (e) {
    throw mapError(e, target)
  }
  if (!isDir) throw new FsBrowseError(400, `不是目录: ${target}`)
  let dirents: Dirent[]
  try {
    dirents = readdirSync(target, { withFileTypes: true })
  } catch (e) {
    throw mapError(e, target)
  }
  const entries = dirents
    .filter((d) => {
      if (shouldHideDirEntry(target, d.name)) return false
      if (d.isDirectory()) return true
      if (d.isSymbolicLink()) {
        try {
          return statSync(join(target, d.name)).isDirectory()
        } catch {
          return false
        }
      }
      return false
    })
    .map((d) => ({ name: d.name, path: join(target, d.name) }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const parentDir = dirname(target)
  return { path: target, parent: parentDir === target ? null : parentDir, entries, home }
}

export async function pickDirectory(initial?: string): Promise<string | null> {
  if (process.platform !== 'win32') {
    throw new FsBrowseError(501, '当前系统不支持系统目录选择窗口，请直接输入或粘贴目录路径')
  }
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms',
    'Add-Type -AssemblyName System.Drawing',
    '$dialog = New-Object System.Windows.Forms.FolderBrowserDialog',
    "$dialog.Description = '选择项目目录'",
    '$dialog.ShowNewFolderButton = $true',
    '$init = $env:AGENT_DESKTOP_PICK_INITIAL',
    'if ($init -and (Test-Path -LiteralPath $init -PathType Container)) { $dialog.SelectedPath = $init }',
    '$owner = New-Object System.Windows.Forms.Form',
    "$owner.FormBorderStyle = 'None'",
    '$owner.ShowInTaskbar = $false',
    '$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen',
    '$owner.Size = New-Object System.Drawing.Size(1, 1)',
    '$owner.Opacity = 0',
    '$owner.TopMost = $true',
    '$owner.Show()',
    '$result = $dialog.ShowDialog($owner)',
    '$owner.Close()',
    'if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $dialog.SelectedPath) {',
    '  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '  [Console]::Out.Write($dialog.SelectedPath)',
    '}',
  ].join('\n')
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  const proc = Bun.spawn(['powershell.exe', '-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded], {
    env: { ...process.env, AGENT_DESKTOP_PICK_INITIAL: initial || '' },
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (exitCode !== 0) {
    throw new FsBrowseError(500, `无法打开目录选择窗口: ${stderr.trim() || `exit ${exitCode}`}`)
  }
  const picked = stdout.trim()
  return picked || null
}
