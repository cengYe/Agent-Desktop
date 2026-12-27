# Agent-Desktop

Agent-Desktop 是一个同时面向 CCode 与 Codex 的桌面宽屏图形操作台。它把现有 Anyplane 的会话核、进程管理、历史记录、审批与实时 WebSocket 事件复用为新界面，不替换也不修改 Anyplane。

桌面端与 Anyplane 手机端共用同一个 `7480` 服务，因此：

- 手机端继续使用 Anyplane 原页面，地址和功能不变。
- 桌面端默认运行在 `http://localhost:7481`，只监听本机回环地址。
- 两端看到同一批历史会话；打开同一会话时，消息、状态和审批实时同步。
- 任一端处理审批后，另一端会同步撤下审批卡片。
- 关闭桌面端不会影响 Anyplane 手机端；停止 Anyplane 后桌面端会提示断线并自动重连。

## 界面能力

- 三栏桌面工作台：历史会话侧栏、实时对话区、会话详情检查器。
- 默认同时展示 CCode 与 Codex 会话，支持全部 / CCode / Codex 三档筛选，并按标题、目录、最后提示搜索。
- 支持实时流式文本、思考过程、工具调用输入/输出、错误、上下文压缩与后台任务事件。
- 支持工具审批、本会话允许、工具轨迹跳转、代码块复制和消息复制。
- 支持 CCode 与 Codex 各自的模型目录、权限模式、思考强度切换；忙碌时可排队发送或中断当前生成。
- 新会话可选择 CCode 或 Codex 后端，并带本机目录浏览器；支持粘贴目录路径逐级选择。
- 历史记录分页加载；长会话不会一次渲染全部内容。
- 支持本地图片附件与在输入框 `Ctrl+V` 粘贴剪贴板图片（PNG/JPEG/GIF/WebP，单张不超过 5MB，最多 4 张）。
- 浅色/深色主题、可折叠侧栏、移动宽度抽屉适配，以及 `prefers-reduced-motion`。

## 启动

### 通过 GitHub Release + npm 安装（当前可用）

每个伙伴在自己的电脑上执行一次：

```powershell
npm install -g bun
npm install -g https://github.com/cengYe/Agent-Desktop/releases/download/v1.0.4/agent-desktop-1.0.4.tgz
agent-desktop doctor
agent-desktop
```

`agent-desktop` 会通过 npm 依赖自动安装 `anyplane@^0.3.3`（当前兼容范围 `0.3.x`），伙伴不需要额外执行 `npm install -g anyplane`。`agent-desktop` 默认会在 `127.0.0.1:7481` 启动服务，优先用 Edge 的独立应用窗口打开桌面界面，然后自动复用或启动包内 Anyplane。关闭终端中的命令或按 `Ctrl+C` 即可停止桌面端服务。

上面的命令使用 npm 直接安装 GitHub Release 中的正式 tarball，并生成全局 `agent-desktop` 命令，不需要伙伴手动克隆仓库或单独安装 Anyplane。升级版本时，把 URL 中的 `v1.0.4` 和文件名替换为新版本号即可。

等 npm Registry 正式发布后，也可以改用更短的命令：

```powershell
npm install -g agent-desktop
agent-desktop doctor
agent-desktop
```

发布到 npm Registry 后，已有安装可以用下面的命令持续更新 Agent-Desktop：

```powershell
npm update -g agent-desktop
agent-desktop doctor
```

### 持续迭代与依赖策略

- Agent-Desktop 自身按 SemVer 持续发布，修复和适配会进入新的 `1.x` 版本。
- npm 依赖使用 `anyplane: ^0.3.3`：安装时自动获得兼容的 `0.3.x` 补丁，不自动跨入可能改变协议的 `0.4.0`。
- Anyplane 出现新的 `0.4.x` 或更大版本时，先更新 Agent-Desktop 的接口适配、运行完整测试，再发布新的 Agent-Desktop 版本并放宽依赖范围。
- 仓库启用 Dependabot 检查 Anyplane 与 GitHub Actions 更新；`agent-desktop doctor` 会显示当前使用的 Anyplane 路径与版本。

常用参数：

```powershell
agent-desktop --no-open
agent-desktop --port 7481 --no-open
agent-desktop --host 127.0.0.1 --anyplane-url http://127.0.0.1:7480
agent-desktop doctor
```

### Windows 双击启动器

仓库自带两个通用批处理，源码目录和 npm 全局安装的电脑都可以直接双击使用：

1. `启动 Agent-Desktop.bat`
   - 在 Agent-Desktop 目录里：用 Bun 在后台启动服务（写入 `.desk-server.pid`），并打开 Edge 独立窗口 / 默认浏览器；如果 7481 已在运行则只打开窗口；Anyplane（7480）未运行时由服务自动拉起
   - 在其他任意位置（或只做了 `npm install -g` 的电脑）：自动调用全局 `agent-desktop` 命令；保持窗口打开即可，按 `Ctrl+C` 或关闭窗口停止（服务自己拉起的 Anyplane 也会一并停止）
   - 需要已安装 Bun 1.4+；在源码目录使用时需先执行一次 `npm install`（安装 anyplane 依赖）
2. `停止 Agent-Desktop.bat`：结束 7481 与 7480 端口上的服务（Agent-Desktop 和 Anyplane 都停止），清理同目录 `.desk-server.pid`，并移除 `AnyPlane-Watchdog` 巡检任务（若存在）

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

仓库发布后，更新 `package.json` 与 README 中的 GitHub 地址即可。安装包只包含 CLI、服务端、前端、文档和 Windows 脚本；不会把测试截图、本地缓存或临时构建文件打进包里。

启动脚本会先探测 `7481` 与 `7480`：

- 如果 `7481` 已有 Agent-Desktop，它只打开桌面窗口。
- 如果 Anyplane 尚未运行，Agent-Desktop 会调用原 `anyplane --no-open` 命令启动它，不会写入 Anyplane 安装目录或配置。
- 如果 Anyplane 已在 `7480` 运行，Agent-Desktop 直接代理它。

## 与手机端共用

手机端无需改动，仍然访问 Anyplane 原来的地址，例如：

```text
http://<电脑局域网IP>:7480/
```

Agent-Desktop 的服务端从 `~/.anyplane/config.json` 读取已有访问令牌，并在 `7481` 的本机代理中注入。令牌不会发送到浏览器前端；`7481` 默认也只绑定 `127.0.0.1`。

桌面端和手机端都是 Anyplane 同一个会话 Hub 的 WebSocket 客户端，因此实时事件和审批状态天然共享。Anyplane 负责真正的 CCode 子进程、磁盘 transcript、文件检查点和模型配置。

Anyplane 对 CCode 会话的改名/归档要求 CLI 进程已退出并完成空闲回收。桌面端会在已知会话仍在线时禁用这两个菜单项；如果服务端仍存在短暂回收窗口，会直接显示 Anyplane 返回的提示。

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl+K` | 打开/关闭会话与命令面板 |
| `Ctrl+N` | 新建 CCode 会话 |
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
| `AGENT_DESKTOP_PORT` | `7481` | 桌面 UI/代理监听端口 |
| `AGENT_DESKTOP_HOST` | `127.0.0.1` | 桌面 UI 监听地址 |
| `ANYPLANE_URL` | `http://127.0.0.1:7480` | 被代理的 Anyplane 服务地址 |
| `ANYPLANE_TOKEN` | 读取配置文件 | 覆盖 Anyplane Bearer 令牌 |
| `ANYPLANE_CONFIG_FILE` | `~/.anyplane/config.json` | 指定 Anyplane 配置文件 |
| `AGENT_DESKTOP_NO_AUTOSTART` | 未设置 | 设为 `1` 时，桌面端不自动启动 Anyplane |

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

`ui-smoke.cjs` 在 1440px 与 390px 宽度下检查布局、搜索、命令面板、目录选择、主题、侧栏、详情标签、工具跳转、复制与控制台。`live-smoke.cjs` 会新建一个临时 CCode 会话并请求一次无害的 `echo` 工具，验证实时输出、持久化历史与跨页面同步；Anyplane 对 CCode 会话有 CLI 退出/空闲回收边界，因此它的清理是尽力而为。

## 兼容性与不修改 Anyplane

桌面端当前按 Anyplane `0.3.3` 的 REST 与 WebSocket 接口适配，接口映射见 [docs/ANYPLANE_COMPATIBILITY.md](docs/ANYPLANE_COMPATIBILITY.md)。Anyplane 的全局 npm 目录与配置文件均不被写入；升级 Anyplane 不会覆盖 Agent-Desktop，反之亦然。若 Anyplane 未来大版本改动这些接口，只需更新本项目的代理或前端适配层。

桌面端使用到的 Lucian UX/UI Prompt 组件与 MIT 许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
