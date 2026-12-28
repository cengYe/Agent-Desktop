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
