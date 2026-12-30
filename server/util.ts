import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const DATA_DIR = process.env.AGENT_DESKTOP_DATA_DIR || join(homedir(), '.agent-desktop')
export const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
export const CODEX_DIR = process.env.CODEX_HOME || join(homedir(), '.codex')

export function ensureDir(dir: string): string {
  mkdirSync(dir, { recursive: true })
  return dir
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export function log(...args: unknown[]): void {
  console.log('[agent-desktop]', ...args)
}

export function warn(...args: unknown[]): void {
  console.warn('[agent-desktop]', ...args)
}

/** 与 Claude Code 的 projects 目录 slug 规则一致：非字母数字 → '-' */
export function sanitizePath(p: string): string {
  return p.replace(/[^a-zA-Z0-9]/g, '-')
}

export function transcriptPathOf(slug: string, sessionId: string): string {
  return join(CLAUDE_DIR, 'projects', slug, `${sessionId}.jsonl`)
}

export function readJsonFile<T>(path: string): T | undefined {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return undefined
  }
}

export function writeJsonFile(path: string, value: unknown, pretty = false): void {
  const tmp = `${path}.tmp`
  writeFileSync(tmp, JSON.stringify(value, null, pretty ? 2 : 0))
  renameSync(tmp, path)
}

/**
 * 传给 CLI 子进程的环境。当 Agent-Desktop 自身是在 Claude Code 宿主会话内启动时，
 * 宿主会向环境注入 CLAUDE_CODE_* / ANTHROPIC_*（如本地代理地址、宿主会话标记），
 * 直接继承会让子 CLI 以“宿主托管会话”模式启动并报 Not logged in。此时剥离这些宿主变量，
 * 让 CLI 像普通终端里一样从 ~/.claude/settings.json 读取自己的网关配置。
 */
export function childEnv(extra?: Record<string, string | undefined>): Record<string, string> {
  const env = { ...process.env } as Record<string, string>
  delete env.ANYPLANE_TOKEN
  const insideHost = Boolean(
    process.env.CLAUDECODE ||
      process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST ||
      process.env.CLAUDE_AGENT_SDK_VERSION ||
      process.env.CLAUDE_CODE_HOST_AUTH_ENV_VAR,
  )
  if (insideHost) {
    for (const key of Object.keys(env)) {
      if (key === 'CLAUDE_CONFIG_DIR') continue
      if (key.startsWith('CLAUDE') || key.startsWith('ANTHROPIC_')) delete env[key]
    }
  }
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value !== undefined) env[key] = value
  }
  return env
}

export async function pumpLines(
  stream: ReadableStream<Uint8Array>,
  onLine: (line: string) => void,
  onError?: (e: unknown) => void,
): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim()
        buf = buf.slice(idx + 1)
        if (!line) continue
        try {
          onLine(line)
        } catch (e) {
          if (onError) onError(e)
          else warn('[pumpLines] 处理行异常:', e)
        }
      }
    }
    if (buf.trim()) {
      try {
        onLine(buf.trim())
      } catch (e) {
        if (onError) onError(e)
        else warn('[pumpLines] 处理行异常:', e)
      }
    }
  } catch (e) {
    if (onError) onError(e)
    else warn('[pumpLines] 读取异常:', e)
  }
}

/** 从候选路径选择真实可执行文件：.exe > .cmd/.bat > 原始 shim。 */
export function pickClaudeCommand(existing: string[], fallback = 'claude'): string {
  const exe = existing.find((p) => /\.exe$/i.test(p))
  if (exe) return exe
  const cmd = existing.find((p) => /\.(cmd|bat)$/i.test(p))
  if (cmd) return cmd
  return existing[0] || fallback
}

/** 解析 claude 可执行文件：AGENT_DESKTOP_CLAUDE_PATH > 真实的 claude.exe > .cmd > PATH 中的 claude */
export function resolveClaudeCommand(): string {
  const explicit = process.env.AGENT_DESKTOP_CLAUDE_PATH
  if (explicit && existsSync(explicit)) return explicit
  const existing: string[] = []
  try {
    const out = Bun.spawnSync(process.platform === 'win32' ? ['where.exe', 'claude'] : ['which', 'claude'], {
      stdout: 'pipe',
      stderr: 'ignore',
      stdin: 'ignore',
    })
    for (const line of out.stdout.toString().split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
      if (existsSync(line)) existing.push(line)
    }
  } catch {}
  if (process.platform === 'win32') {
    const dirs = new Set<string>()
    for (const p of existing) dirs.add(dirname(p))
    if (process.env.APPDATA) dirs.add(join(process.env.APPDATA, 'npm'))
    dirs.add(join(homedir(), '.local', 'bin'))
    dirs.add(join(homedir(), '.bun', 'bin'))
    for (const dir of dirs) {
      const pkgExe = join(dir, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
      if (existsSync(pkgExe)) existing.push(pkgExe)
      for (const name of ['claude.exe', 'claude.cmd']) {
        const candidate = join(dir, name)
        if (existsSync(candidate)) existing.push(candidate)
      }
    }
  }
  return pickClaudeCommand(existing)
}

/** 生成可执行文件 + 参数的 argv；Windows 下 .cmd/.bat shim 通过 cmd.exe 启动。 */
export function claudeSpawnArgv(args: string[], cmd = resolveClaudeCommand()): string[] {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd)) {
    const comspec = process.env.ComSpec || join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe')
    return [comspec, '/d', '/s', '/c', 'call', cmd, ...args]
  }
  return [cmd, ...args]
}

/** 解析 codex 可执行文件：AGENT_DESKTOP_CODEX_PATH > PATH 中的真实 codex.exe > PATH */
export function resolveCodexCommand(): string {
  const explicit = process.env.AGENT_DESKTOP_CODEX_PATH
  if (explicit && existsSync(explicit)) return explicit
  if (process.platform === 'win32') {
    const pkg = process.arch === 'arm64'
      ? { name: '@openai/codex-win32-arm64', triple: 'aarch64-pc-windows-msvc' }
      : { name: '@openai/codex-win32-x64', triple: 'x86_64-pc-windows-msvc' }
    const roots: string[] = []
    try {
      const out = Bun.spawnSync(['where.exe', 'codex'], { stdout: 'pipe', stderr: 'ignore', stdin: 'ignore' })
      for (const line of out.stdout.toString().split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
        roots.push(join(dirname(line), 'node_modules'))
      }
    } catch {}
    if (process.env.APPDATA) roots.push(join(process.env.APPDATA, 'npm', 'node_modules'))
    for (const root of roots) {
      const candidates = [
        join(root, '@openai', 'codex', 'node_modules', pkg.name, 'vendor', pkg.triple, 'bin', 'codex.exe'),
        join(root, pkg.name, 'vendor', pkg.triple, 'bin', 'codex.exe'),
        join(root, pkg.name, 'bin', 'codex.exe'),
      ]
      for (const candidate of candidates) if (existsSync(candidate)) return candidate
    }
  }
  const found = Bun.which('codex') ?? (process.platform === 'win32' ? Bun.which('codex.exe') ?? Bun.which('codex.cmd') : null)
  return found || 'codex'
}

export interface ImageAttachment {
  name: string
  mediaType: string
  dataBase64: string
}

export interface FileAttachment {
  name: string
  mediaType?: string
  dataBase64: string
}

export const MAX_IMAGE_BASE64 = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

export function isAllowedImageType(mediaType: string): boolean {
  return ALLOWED_IMAGE_TYPES.includes(mediaType)
}

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024
export const MAX_DOCUMENT_TOTAL_BYTES = 40 * 1024 * 1024
export const MAX_FILES_PER_MESSAGE = 6
export const MAX_IMAGES_PER_MESSAGE = 4
