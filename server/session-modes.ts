import type { BackendName, ConnectionMode } from './types'

/** 旧 Agent 实现仅作为内部兜底保留，可用环境变量强制启用；正常情况下统一走桌面协议。 */
export function defaultMode(): ConnectionMode {
  return process.env.AGENT_DESKTOP_LEGACY_AGENT === '1' ? 'agent' : 'desktop'
}

export function normalizeMode(value: unknown): ConnectionMode {
  if (value === 'desktop' || value === 'agent') return value
  return defaultMode()
}

export function getSessionMode(_backend: BackendName, _id: string | undefined): ConnectionMode {
  return defaultMode()
}
