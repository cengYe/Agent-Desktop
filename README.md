# Agent-Desktop

Agent-Desktop 是一个同时面向 Claude Code（Claude）与 Codex 的本地桌面宽屏图形操作台。v1.1.0 起内置本地引擎，直接驱动本机已安装的 `claude` 与 `codex` CLI，**不依赖 Anyplane，也不需要单独启动 7480 服务**。

- 服务默认运行在 `http://127.0.0.1:7481`，仅监听本机回环地址。
- 不依赖 `@anthropic-ai/claude-agent-sdk`，也不创建或读取 Claude Desktop 的配置/文件。
- 直接以流式 JSON 协议驱动本机 `claude` CLI，并复用同一个 `codex app-server` 进程管理 Codex 会话。
- 会话历史直接读取本机 `~/.claude/projects` 与 `~/.codex/sessions`，不经过第三方代理。
- 本机运行数据（上传图片、归档回收站、会话模型记录）保存在 `~/.agent-desktop`。

## 界面能力

- 三栏桌面工作台：历史会话侧栏、实时对话区、会话详情检查器。
- 默认同时展示 Claude 与 Codex 会话，支持全部 / Claude / Codex 三档筛选，并按标题、目录、最后提示搜索。
- 支持实时流式文本、思考过程、工具调用输入/输出、错误、上下文压缩与后台任务事件。
- **思考过程默认折叠为单行卡片**（流式时仅显示「思考中」，不自动展开刷屏），点击可展开查看全文，行为与 Claude Desktop 类似。
- 支持工具审批、本会话允许、工具轨迹跳转、代码块复制和消息复制。
- 支持 Claude 与 Codex 各自的模型目录、权限模式、思考强度切换；忙碌时可排队发送或中断当前生成。
- 新会话可选择 Claude 或 Codex 后端，并带本机目录浏览器；支持粘贴目录路径逐级选择。
- 历史记录分页加载；长会话不会一次渲染全部内容。
- **切换会话不刷新整页**：复用已加载的会话缓存与消息 DOM，仅增量追加/刷新变化记录并恢复滚动位置。
- 支持图片附件与在输入框 `Ctrl+V` 粘贴剪贴板图片（PNG/JPEG/GIF/WebP，单张不超过 5MB，最多 4 张）。
- 支持多文档附件：点击 `+` 选择文件，或直接把文件拖拽到窗口；单条消息最多 6 个文档（单个不超过 20MB，合计不超过 40MB）。
  - 支持 Markdown、TXT、CSV/TSV、JSON、YAML、XML、HTML、日志、常见代码文件、DOCX、XLSX、PDF。
  - DOCX/XLSX 会在本机自动提取文本（Word 段落与表格、Excel 各工作表转为 TSV）保存到 `~/.agent-desktop/uploads/`；PDF 保存原文件。发送时把原始文件与提取文本的本地路径交给 Claude/Codex 用自己的文件读取工具查看。
  - 旧版二进制 `.doc` / `.xls` 暂不支持，请另存为 `.docx` / `.xlsx` 或 `.csv` 后再添加。
  - 消息气泡和历史记录中会显示文件卡片（文件名 + 大小），不会把提取出的全文塞进聊天界面。
- 左侧会话栏与右侧「会话详情」采用柔和的中性配色（浅色暖灰侧栏 / 深色低对比），突出内容本身。
- 中间对话区采用 Claude Desktop 风格：居中窄列、不重复显示每个片段的头像/标题、思考行朴素折叠、工具卡片紧凑、细滚动条与简洁圆角输入框（橙色发送按钮）。
- 浅色/深色主题、可折叠侧栏、移动宽度抽屉适配，以及 `prefers-reduced-motion`。

## 前置条件

- [Bun](https://bun.sh/) 1.4+（服务端运行时）
- Node.js 20+（仅 npm 全局 CLI 包装需要）
- 已安装并登录的 Claude Code CLI：`claude --version`
- 可选：已安装并登录的 Codex CLI：`codex --version`

## 启动

### 通过 GitHub Release + npm 安装

```powershell
npm install -g bun
npm install -g https://github.com/cengYe/Agent-Desktop/releases/download/v1.1.0/agent-desktop-1.1.0.tgz
agent-desktop doctor
agent-desktop
```

`agent-desktop` 默认在 `127.0.0.1:7481` 启动服务，并用内置的原生桌面窗口（Windows 上为 `desktop/AgentDesktop.exe`，基于系统 WebView2，标题栏与界面同色、随深浅主题切换）打开；找不到原生窗口程序时回退到 Edge 独立应用窗口。设置 `AGENT_DESKTOP_EDGE=1` 可强制使用 Edge 窗口。关闭终端中的命令或按 `Ctrl+C` 即可停止服务。

也可以使用更短的 npm Registry 安装命令（发布后）：

```powershell
npm install -g agent-desktop
npm update -g agent-desktop
```

常用参数：

```powershell
agent-desktop --no-open
agent-desktop --port 7481 --no-open
agent-desktop --host 127.0.0.1
agent-desktop doctor
```

`agent-desktop doctor` 会检查 Bun、`claude` / `codex` CLI 版本，以及本地服务是否在运行。

### Windows 双击启动器

1. `启动 Agent-Desktop.bat`
   - 在 Agent-Desktop 目录里：用 Bun 在后台启动服务（写入 `.desk-server.pid`），并打开原生桌面窗口 `desktop\AgentDesktop.exe`（需要系统已有 WebView2 Runtime，Win11 自带；也可设 `AGENT_DESKTOP_EDGE=1` 回退到 Edge 独立窗口）；如果 7481 已在运行则只打开窗口。启动窗口就绪后会自动关闭，无需保留终端；服务端以无窗口方式在后台启动，不会额外弹出终端窗口。启动器会定位真正的 `bun.exe`（兼容 `npm install -g bun`，不会把 `bun.ps1` shim 当作程序打开），启动失败时查看目录下的 `.agent-desktop-server.err.log`。
   - 在其他任意位置（或只做了 `npm install -g` 的电脑）：自动调用全局 `agent-desktop` 命令。
2. `停止 Agent-Desktop.bat`：结束 7481 端口上的 Agent-Desktop 服务、清理同目录 `.desk-server.pid` 并关闭桌面窗口（不会影响其他程序），执行完成后终端窗口会自动关闭。

### 从源码运行

```powershell
cd Agent-Desktop
bun run server.ts
```

然后打开 `http://localhost:7481`。

### 验证与发布 npm 包

```powershell
npm pack --dry-run
npm pack
npm login
npm publish --access public
```

## 引擎说明

Claude 会话按 Claude Desktop 的方式驱动本机 claude CLI；Codex 会话按 Codex 桌面版的方式连接本机 app-server。旧版连接实现仅作为内部兜底保留（设置 `AGENT_DESKTOP_LEGACY_AGENT=1` 可强制启用），界面上不再出现额外选择。两种实现共用同一份本机历史（`~/.claude/projects`、`~/.codex/sessions`）。

### Claude

- 按 Claude Desktop 启动 bundled claude-code 时的 `CLAUDE_LAUNCHER_CONTRACT` 传参：`--await-initialize`、`--replay-user-messages`、`--thinking-display summarized`、`--setting-sources user,project,local`、`--permission-prompt-tool=stdio`，并在新会话预分配 `--session-id`。
- initialize 控制请求失败时自动重试一次；进程意外退出会提示，下一条消息通过 `--resume` 恢复。
- 新会话首次发送后前端会话键自动从 `n|<cwd>` 升级为 `s|<slug>|<sessionId>`。
- 历史记录读取 `~/.claude/projects/<slug>/<sessionId>.jsonl`，分页加载；磁盘上的新记录通过 tailer 增量推送到界面。
- 改名会写入 `custom-title` 记录；归档将 transcript 移入 `~/.agent-desktop/trash/claude/`，可恢复。
- 当 Agent-Desktop 由其他 Claude Code 宿主会话启动时，子进程会清理宿主注入的 `CLAUDECODE*` / `ANTHROPIC_*` 环境变量，让 `claude` 读取自身 `~/.claude/settings.json` 的登录与网关配置。

### Codex

- 参考 Codex 桌面版：连接常驻的 `codex app-server --listen ws://127.0.0.1:<port>`（默认 7482，可用 `AGENT_DESKTOP_CODEX_WS_PORT` 覆盖）。若端口已在监听且由当前版本启动则复用，否则在隐藏控制台中启动并写日志到 `~/.agent-desktop/logs/codex-app-server.log`；旧版无隐藏控制台的实例会被自动替换。
- app-server 与 Codex 的 shell 子进程共用隐藏控制台，执行命令时不会弹出终端窗口；停止 Agent-Desktop 时会一并结束，Windows 上无需（也无法从管理员终端）启动 daemon 模式。
- 通过 JSON-RPC 管理 `thread/list`、`thread/start`、`thread/resume`、`thread/turns/list`、`thread/items/list`、`model/list`、`turn/start`、`turn/steer`、`turn/interrupt` 等；审批请求转换为界面审批卡片。
- 未知的 server request 会记录日志并礼貌拒绝；协议字段可用 `codex app-server generate-json-schema --out <dir>` 对照官方 schema。
- 历史与列表优先使用 app-server，必要时回退到本机 `~/.codex/sessions` rollout 文件。

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl+K` | 打开/关闭会话与命令面板 |
| `Ctrl+N` | 新建 Claude 会话 |
| `Ctrl+B` | 折叠/展开历史侧栏 |
| `/` | 聚焦历史会话搜索 |
| `Ctrl+R` | 刷新会话列表与当前历史 |
| `F2` | 重命名当前会话 |
| `Enter` | 发送；忙碌且输入非空时加入队列 |
| `Shift+Enter` | 输入换行 |
| `Esc` | 关闭弹层；生成中且输入框聚焦时中断生成 |

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `AGENT_DESKTOP_PORT` | `7481` | 桌面 UI/服务监听端口 |
| `AGENT_DESKTOP_HOST` | `127.0.0.1` | 监听地址 |
| `AGENT_DESKTOP_OPEN` | 未设置 | 设为 `1` 启动后打开窗口；`agent-desktop` 默认会设置 |
| `AGENT_DESKTOP_EDGE` | 未设置 | 设为 `1` 时强制用 Edge 独立应用窗口代替原生 WebView2 窗口 |
| `AGENT_DESKTOP_DATA_DIR` | `~/.agent-desktop` | 本机运行数据目录（上传图片、归档、状态） |
| `AGENT_DESKTOP_CODEX_WS_PORT` | `7482` | Codex 复用的 `codex app-server --listen ws://127.0.0.1:<port>` 端口 |
| `AGENT_DESKTOP_CLAUDE_PATH` | 自动探测 | 指定 `claude` 可执行文件路径 |
| `AGENT_DESKTOP_CODEX_PATH` | 自动探测 | 指定 `codex` 可执行文件路径 |
| `CLAUDE_CONFIG_DIR` | `~/.claude` | Claude Code 配置与 transcript 根目录 |
| `CODEX_HOME` | `~/.codex` | Codex 配置与会话记录根目录 |

## 验证

```powershell
bun test
node --check public/app.js
node --check public/core.js
```

浏览器冒烟测试与真实端到端测试需要 `playwright-core`，并默认连接运行中的桌面服务：

```powershell
$env:PLAYWRIGHT_CORE_PATH='C:\path\to\playwright-core'
node tests/ui-smoke.cjs
node tests/live-smoke.cjs
```

`ui-smoke.cjs` 在 1440px 与 390px 宽度下检查布局、搜索、命令面板、目录选择、主题、侧栏、详情标签、工具跳转、复制与控制台。`live-smoke.cjs` 会新建一个临时 Claude 会话并请求一次无害的 `echo` 工具，验证实时输出与持久化历史。

## 第三方声明

桌面端使用到的 Lucian UX/UI Prompt 组件，以及从 Anyplane 0.3.3（MIT）改编的引擎协议处理代码，许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
