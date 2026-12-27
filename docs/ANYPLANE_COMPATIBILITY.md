# Anyplane compatibility

Claude Desk `1.0.4` is adapted to the Anyplane `0.3.x` HTTP and WebSocket surface. The npm dependency is `anyplane: ^0.3.3`, so compatible `0.3.x` patch releases are installed automatically while breaking minor/major releases such as `0.4.0` wait for an explicit adapter review. The bundled CLI is preferred, with a system-wide Anyplane as fallback. Claude Desk treats Claude Code and Codex as equal first-class backends and does not patch Anyplane or write its config.

## Shared backend

```text
Phone / Anyplane UI ───────► http://LAN-IP:7480  (unchanged Anyplane)
                                      ▲
Desktop browser ─► 127.0.0.1:7481 ────┘ REST + WebSocket proxy
                   Claude Desk
```

The desktop proxy reads the existing token from `~/.anyplane/config.json` (or `ANYPLANE_TOKEN`). The token stays on the server side and is injected into upstream requests.

## REST endpoints used

| Endpoint | Use in Claude Desk |
| --- | --- |
| `GET /api/config` | permission modes, effort levels, model tiers |
| `GET /api/backends/status` | Claude/Codex readiness in the sidebar footer |
| `GET /api/claude/model-names` | real model names behind tier pills |
| `GET /api/sessions` | shared history list and live status |
| `POST /api/sessions` | create the lazy new-session key |
| `GET /api/history/:slug/:sessionId` | Claude history and `before` pagination |
| `GET /api/codex/history/:sessionId` | Codex history when the “全部” filter is used |
| `POST /api/sessions/rename` | offline Claude/Codex rename |
| `POST /api/sessions/archive` | move a session to Anyplane trash |
| `POST /api/sessions/restore` | undo an archive |
| `GET /api/fs/list` | directory picker for new sessions |

## WebSocket endpoint and frames

Desktop connects through `GET /ws/sessions/:encodedKey` on port `7481`; the proxy forwards it to Anyplane on `7480` with the token query parameter.

Client to Anyplane:

| `kind` | Purpose |
| --- | --- |
| `attach` | join the session hub, replay approvals and reconnect events |
| `tail_subscribe` | follow an offline Claude transcript from `fileBytes` |
| `user` | send a prompt, queued prompt or images |
| `control` | `interrupt`, `set_model`, `set_permission_mode`, `compact` |
| `update_env` | `CLAUDE_CODE_EFFORT_LEVEL` |
| `approval` | allow, deny, or allow for this session |

Anyplane to desktop:

- `status`, `approval_request`, `approval_resolved`, `approval_auto`
- `cli` with Claude stream-json messages (`stream_event`, `assistant`, `user`, `system`, `result`, `control_response`)
- `tail`, `tail_reset`, `replay_gap`
- `moved` for lazy new-session upgrade or `/clear`
- `error`, `query_result`, side-question events

## Upgrade check

Claude Desk follows SemVer for its own releases. Install the latest package with `npm update -g claude-code-desk` once the package is published to the npm Registry, or install the newest GitHub Release tarball. Dependabot opens npm dependency PRs, and releases should run the checks below before widening the Anyplane range.

After upgrading Anyplane:

1. Check `GET /api/config`, `GET /api/sessions`, and `GET /api/history/...` through `7481`.
2. Open one historical Claude session and confirm the WebSocket `status` frame arrives.
3. Send a queued prompt, approve/deny a tool request, and verify the turn appears in Anyplane's original mobile page.
4. Re-run `bun test` and the browser smoke scripts.

Normal Anyplane patch/minor upgrades do not touch files under `claude-code-desk`. A breaking upstream API change would only require adapting `server.ts`, `public/app.js`, or `public/core.js`.
