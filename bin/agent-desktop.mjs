#!/usr/bin/env node
/** npm CLI for Agent-Desktop. Keeps the npm entry compatible with Node while running the server on Bun. */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const PACKAGE_ROOT = resolve(dirname(__filename), '..')
const SERVER_ENTRY = join(PACKAGE_ROOT, 'server.ts')
const PACKAGE = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'))
const IS_WIN = process.platform === 'win32'

const HELP = `Agent-Desktop ${PACKAGE.version}

桌面优先的 CCode 图形操作台，复用本机 Anyplane 的会话与 CCode 运行能力。

用法:
  agent-desktop [选项]
  agent-desktop doctor
  agent-desktop --version
  agent-desktop --help

选项:
  --no-open              只启动服务，不自动打开桌面窗口
  -p, --port <端口>       Agent-Desktop 监听端口（默认 7481）
  --host <地址>           监听地址（默认 127.0.0.1，仅本机）
  --anyplane-url <URL>    自定义 Anyplane 服务地址（默认读取配置或 7480）

首次使用:
  npm install -g bun
  npm install -g agent-desktop
  agent-desktop

agent-desktop 会随依赖安装 anyplane ^0.3.3（0.3.x）。
也可以先运行 agent-desktop doctor 检查 Bun、内置 Anyplane、配置文件和连接状态。`

function findExecutable(names, knownPaths = []) {
  for (const candidate of knownPaths) {
    if (candidate && existsSync(candidate)) return candidate
  }
  for (const directory of (process.env.PATH || '').split(delimiter)) {
    if (!directory) continue
    for (const name of names) {
      const candidate = join(directory, name)
      if (existsSync(candidate)) return candidate
    }
  }
  return null
}

function findBun() {
  if (typeof globalThis.Bun !== 'undefined') return process.execPath
  if (IS_WIN) {
    const names = ['bun.exe', 'bun.cmd', 'bun.bat']
    const dirs = (process.env.PATH || '').split(delimiter).filter(Boolean)
    for (const directory of dirs) {
      const exe = join(directory, 'bun.exe')
      if (existsSync(exe)) return exe
      const nested = join(directory, 'node_modules', 'bun', 'bin', 'bun.exe')
      if (existsSync(nested)) return nested
    }
    return findExecutable(names, [join(homedir(), '.bun', 'bin', 'bun.exe')])
  }
  return findExecutable(['bun'], [join(homedir(), '.bun', 'bin', 'bun'), '/usr/local/bin/bun', '/opt/homebrew/bin/bun'])
}

function findAnyplane() {
  if (IS_WIN) {
    return findExecutable(['anyplane.cmd', 'anyplane.exe', 'anyplane.ps1'], [
      join(PACKAGE_ROOT, 'node_modules', '.bin', 'anyplane.cmd'),
      join(homedir(), 'AppData', 'Roaming', 'npm', 'anyplane.cmd'),
      join(homedir(), '.bun', 'bin', 'anyplane.exe'),
    ])
  }
  return findExecutable(['anyplane'], [
    join(PACKAGE_ROOT, 'node_modules', '.bin', 'anyplane'),
    join(homedir(), '.bun', 'bin', 'anyplane'),
    '/usr/local/bin/anyplane',
  ])
}

function readAnyplaneConfig() {
  const candidates = [
    process.env.ANYPLANE_CONFIG_FILE,
    join(process.cwd(), 'anyplane.config.json'),
    join(homedir(), '.anyplane', 'config.json'),
  ].filter(Boolean)
  for (const file of candidates) {
    if (!existsSync(file)) continue
    try {
      return { file, config: JSON.parse(readFileSync(file, 'utf8')) }
    } catch {
      return { file, config: {} }
    }
  }
  return { file: null, config: {} }
}

function runVersion(executable, args = ['--version']) {
  if (!executable) return null
  try {
    const result = IS_WIN && /\.(cmd|bat)$/i.test(executable)
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', `"${executable}" ${args.join(' ')}`], { encoding: 'utf8', windowsHide: true })
      : spawnSync(executable, args, { encoding: 'utf8', windowsHide: true })
    return result.status === 0 ? result.stdout.trim().split(/\r?\n/)[0] : null
  } catch {
    return null
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 1800) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) })
  } catch {
    return null
  }
}

async function doctor(env) {
  const bun = findBun()
  const anyplane = findAnyplane()
  const { file: configFile, config } = readAnyplaneConfig()
  const token = env.ANYPLANE_TOKEN || config.authToken || ''
  const port = Number(env.AGENT_DESKTOP_PORT || 7481)
  const backendUrl = (env.ANYPLANE_URL || `http://127.0.0.1:${config.port || 7480}`).replace(/\/+$/, '')
  const headers = token ? { authorization: `Bearer ${token}` } : {}

  console.log(`Agent-Desktop ${PACKAGE.version} (adapter: anyplane 0.3.x)`)
  console.log(`  Node:      ${process.version}`)
  console.log(`  Bun:       ${bun ? `${runVersion(bun) || 'found'} (${bun})` : 'NOT FOUND — install Bun 1.4+ first'}`)
  let anyplaneVersion = ''
  const bundledPackage = join(PACKAGE_ROOT, 'node_modules', 'anyplane', 'package.json')
  if (anyplane && existsSync(bundledPackage)) {
    try {
      anyplaneVersion = `v${JSON.parse(readFileSync(bundledPackage, 'utf8')).version}`
    } catch {}
  }
  if (!anyplaneVersion && anyplane) anyplaneVersion = runVersion(anyplane) || ''
  console.log(`  Anyplane:  ${anyplane ? `${anyplaneVersion ? `${anyplaneVersion} ` : ''}(${anyplane})` : 'NOT FOUND — reinstall agent-desktop or run: npm install -g anyplane'}`)
  console.log(`  Config:    ${configFile || 'not found (defaults will be used)'}`)
  console.log(`  Token:     ${token ? 'configured (hidden)' : 'not configured'}`)

  const deskResponse = await fetchWithTimeout(`http://127.0.0.1:${port}/__desk/health`)
  console.log(`  Desk:      ${deskResponse?.ok ? `running at http://127.0.0.1:${port}/` : `not running on ${port}`}`)

  const backendResponse = await fetchWithTimeout(`${backendUrl}/api/config`, { headers })
  if (!backendResponse) console.log(`  Anyplane:  ${backendUrl} unreachable`)
  else if (backendResponse.ok) console.log(`  Anyplane:  ${backendUrl} reachable and authorized`)
  else if (backendResponse.status === 401) console.log(`  Anyplane:  ${backendUrl} reachable, but the token is missing or invalid`)
  else console.log(`  Anyplane:  ${backendUrl} returned HTTP ${backendResponse.status}`)

  return (bun && anyplane && backendResponse?.ok) ? 0 : 1
}

function parseLaunchArgs(rawArgs, baseEnv) {
  const env = { ...baseEnv }
  const serverArgs = []
  let noOpen = env.AGENT_DESKTOP_OPEN === '0'

  for (let index = 0; index < rawArgs.length; index += 1) {
    const arg = rawArgs[index]
    if (arg === '--no-open') {
      noOpen = true
      serverArgs.push(arg)
    } else if (arg === '--port' || arg === '-p') {
      const value = rawArgs[index + 1]
      if (!value) throw new Error('缺少 --port 参数值')
      env.AGENT_DESKTOP_PORT = value
      index += 1
    } else if (arg === '--host') {
      const value = rawArgs[index + 1]
      if (!value) throw new Error('缺少 --host 参数值')
      env.AGENT_DESKTOP_HOST = value
      index += 1
    } else if (arg === '--anyplane-url') {
      const value = rawArgs[index + 1]
      if (!value) throw new Error('缺少 --anyplane-url 参数值')
      env.ANYPLANE_URL = value
      index += 1
    } else {
      throw new Error(`未知参数: ${arg}`)
    }
  }

  env.AGENT_DESKTOP_OPEN = noOpen ? '0' : '1'
  if (!env.AGENT_DESKTOP_PORT) env.AGENT_DESKTOP_PORT = '7481'
  if (!env.AGENT_DESKTOP_HOST) env.AGENT_DESKTOP_HOST = '127.0.0.1'
  return { env, serverArgs }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--version') || args.includes('-v')) {
    console.log(PACKAGE.version)
    return
  }
  if (args.includes('--help') || args.includes('-h')) {
    console.log(HELP)
    return
  }
  if (args[0] === 'doctor') {
    process.exitCode = await doctor(process.env)
    return
  }

  let launch
  try {
    launch = parseLaunchArgs(args, process.env)
  } catch (error) {
    console.error(`agent-desktop: ${error.message}\n\n${HELP}`)
    process.exitCode = 1
    return
  }

  if (typeof globalThis.Bun !== 'undefined') {
    Object.assign(process.env, launch.env)
    await import(SERVER_ENTRY)
    return
  }

  const bun = findBun()
  if (!bun) {
    console.error([
      'Agent-Desktop 需要 Bun 1.4+，但当前没有找到 Bun。',
      '',
      '请任选一种方式安装后重新运行 agent-desktop：',
      '  npm install -g bun',
      IS_WIN ? '  powershell -c "irm bun.sh/install.ps1 | iex"' : '  curl -fsSL https://bun.sh/install | bash',
    ].join('\n'))
    process.exitCode = 1
    return
  }

  const useCmdShim = IS_WIN && /\.(cmd|bat)$/i.test(bun)
  const command = useCmdShim ? 'cmd.exe' : bun
  const commandArgs = useCmdShim
    ? ['/d', '/s', '/c', `"${bun}" "${SERVER_ENTRY}" ${launch.serverArgs.map((item) => `"${item}"`).join(' ')}`]
    : [SERVER_ENTRY, ...launch.serverArgs]

  const child = spawn(command, commandArgs, {
    cwd: PACKAGE_ROOT,
    env: launch.env,
    stdio: 'inherit',
    windowsHide: false,
  })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => {})
  child.on('error', (error) => {
    console.error(`agent-desktop: 无法启动 Bun: ${error.message}`)
    process.exit(1)
  })
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
}

await main()
