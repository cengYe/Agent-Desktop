export type BackendName = 'claude' | 'codex'

/** agent = 现有本地引擎实现；desktop = 参考 Claude Desktop / Codex 桌面版的连接协议 */
export type ConnectionMode = 'agent' | 'desktop'

export interface HistoryBlock {
  kind: 'text' | 'thinking' | 'tool_use' | 'tool_result' | 'image'
  text?: string
  name?: string
  id?: string
  input?: unknown
  isError?: boolean
  src?: string
}

export interface HistoryUsage {
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  reasoningTokens?: number
}

export interface HistoryMessage {
  uuid?: string
  messageId?: string
  usageKey?: string
  usage?: HistoryUsage
  role: 'user' | 'assistant' | 'system'
  subtype?: string
  blocks: HistoryBlock[]
  timestamp?: string
  isMeta?: boolean
  compactMeta?: { trigger?: string; preTokens?: number; postTokens?: number; summary?: string }
  rewindable?: boolean
}

export interface CliMessage {
  type: string
  subtype?: string
  session_id?: string
  uuid?: string
  message?: unknown
  request_id?: string
  request?: { subtype: string; [k: string]: unknown }
  response?: unknown
  [k: string]: unknown
}

export interface HistoryPage {
  messages: HistoryMessage[]
  fileBytes: number
  hasMore: boolean
  nextBefore?: number
}

export interface ApprovalDecision {
  behavior: 'allow' | 'deny'
  updatedInput?: unknown
  message?: string
  rememberTool?: boolean
  updatedPermissions?: unknown
}

export interface PendingApproval {
  requestId: string
  toolName: string
  input: unknown
  outsidePath?: string
}

export interface SessionState {
  spawned: boolean
  busy: boolean
  waiting: boolean
  sessionState: 'idle' | 'running' | 'requires_action'
  sessionId?: string
  clients: number
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; reasoningTokens?: number }
  context?: {
    usedTokens: number
    windowSize: number
    outputTokens: number
    inputTokens: number
    cacheReadTokens: number
    cacheWriteTokens: number
    reasoningTokens?: number
  }
  permissionMode?: string
  effort?: string
  pendingApprovalIds: string[]
  activeTaskCount?: number
  activeTasks?: unknown[]
  busySince?: number | null
  lastActivityAt?: number | null
  interrupting?: boolean
  slashCommands?: Array<{ name: string; description?: string }>
  model?: string
  tailing?: boolean
  liveStatus?: string
  goal?: unknown
  exited?: boolean
  exitCode?: number
  capabilities?: Record<string, unknown>
  mode?: ConnectionMode
}

export interface SessionRow {
  key: string
  sessionId: string
  slug: string
  cwd?: string
  title?: string
  lastPrompt?: string
  mtime: number
  sizeBytes: number
  status: 'busy' | 'idle' | 'waiting' | 'offline'
  live?: { pid: number; startedAt?: string; kind?: string }
  backend: BackendName
  mode?: ConnectionMode
  gitBranch?: string
  dirExists?: boolean
  managed: SessionState
}

export interface Capabilities {
  fileCheckpoint: boolean
  branch: boolean
  tailer: boolean
  aiTitle: boolean
  externalGate: boolean
  modelCatalog: boolean
  queries: string[]
}

export const CAPABILITIES: Record<BackendName, Capabilities> = {
  claude: {
    fileCheckpoint: false,
    branch: true,
    tailer: true,
    aiTitle: false,
    externalGate: false,
    modelCatalog: false,
    queries: ['get_context_usage', 'mcp_status', 'get_settings'],
  },
  codex: {
    fileCheckpoint: false,
    branch: false,
    tailer: false,
    aiTitle: false,
    externalGate: false,
    modelCatalog: true,
    queries: ['mcp_status'],
  },
}
