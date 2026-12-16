# dsh-plugin-dispatch

在 dsh（0.3.0-rc.3）上实现「高级模型主控 + 次等模型执行」的完整版调度插件（Batch 1–3）：

- **Batch 1**：主控 preset、事项（space）与七章节 `context.md` 简报、独立执行会话（默认 `deepseek-official/deepseek-flash` + `reasoningEffort: max`）、`[任务回报]` 自动回主控、原生三栏工作台（事项/简报/任务详情/动态流/打开任务或复核会话）。
- **Batch 2**：完成标准的机器检查（任务结束时自动运行，写入 `verification`）、核对门禁（回报送达 + 必须给出 conclusion、至少一条 evidence、open_issues；机器检查/独立复核不得失败或进行中才能结案）、独立只读复核（`reviewer` preset，仅 read/glob/grep）、返工（主控 `assignment_send` 或复核 `auto_rework`）与返工上限、遗留问题、核对/返工记录在工作台与动态流展示。
- **Batch 3**：完整任务状态机（`queued / running / verifying / closed / stopped / cancelled / taken_over`，迁移规则由宿主强制校验）、执行失败自动重试（上限可配）、`stopped` 可续跑/接手、待投回报队列落盘（`pendingDeliveries` + `deliveredKeys`）、主控忙时排队并在空闲后**合并为一条 `[任务回报]`** 投递、dsh 重启后恢复运行中任务（`ctx.agents.resume`，失败则明确标记 `stopped(resume_failed)` 并发送 `[任务停止]`，可用 `assignment_resume` 续跑/新建会话兜底）、未送达回报补投且按交付键去重。

## 组成

- `lib/index.js`：宿主插件，提供 `dispatch` 服务（事项、任务状态机、机器检查、独立复核、返工/重试、持久化投递队列、重启恢复、动态流、HTTP API）：
  - v3 状态持久化到 `state.json`（`spaces / tasks / activity / pendingDeliveries / deliveredKeys`）；每个事项的 `context.md` 是磁盘上的真实文件；
  - 自动迁移旧薄版 `tasks.json` 与 v2 状态；旧状态名 `completed → verifying`、`failed → stopped(legacy_failed)`、`interrupted → stopped(legacy_interrupted)`；
  - 任务执行会话用 `ctx.agents.create` + `agentPresets.mount` 创建，重启恢复用 `ctx.agents.resume`；任务默认 `standard` 预设、`deepseek-official/deepseek-flash` + `effort=max`；
  - 独立复核会话用独立只读 `reviewer` 预设（`dsh-tool-fs` 关闭 write/edit/applyPatch，只读 + 搜索；不挂 bash）；
  - 回报投递：主控在线空闲时立即投递；主控忙时标记 `queuedWhileBusy` 等待；离线/重启期间留在磁盘队列；空闲或重启恢复后按 coordinator 合并为一条带交付键的 `[任务回报]` / `[复核回报]`；发送前落盘 `attemptedAt` 并扫描主控会话日志按交付键去重；
  - HTTP API：`GET /api/dsh-plugin-dispatch/workbench`（`apiVersion: 1`，含 `spaces`（含 `sections`）、`tasks`、`activity`、`summary`、`pendingDeliveries`）和 `GET /api/dsh-plugin-dispatch/tasks?sessionId=<主控会话 ID>`（可按 `spaceId` 过滤）。
- `lib/checks.js`：机器检查。支持 `file_exists / file_contains / file_not_contains / heading_contains`（兼容 `exists / contains / not_contains / title_contains` 等别名）；路径相对任务 `cwd`；`heading_contains` 支持 Markdown ATX 与 setext 标题；`case_sensitive: false` 可忽略大小写；最多 50 项，单文件 32MB。
- `lib/review.js`：只读复核提示词与复核回复解析（优先解析 fenced JSON / 平衡 JSON，兜底纯文本 verdict）。输出 `{ status: passed|failed|error, summary, evidence, issues }`。
- `lib/context.js`：`context.md` 纯函数工具。固定七章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步；支持整份重写或按章节替换/追加，章节名兼容英文别名。
- `lib/coordinator.js`：只挂载在主控 preset 中的插件：中文主控提示词 + 十四个工具：
  - 事项：`space_create / space_update / space_list / space_context_read / space_context_write`；
  - 任务：`assignment_create`（含 `checks`）、`assignment_send`、`assignment_review`、`assignment_summary`（必填 `conclusion / evidence / open_issues`）、`assignment_list`、`assignment_cancel`、`assignment_stop`、`assignment_resume`、`assignment_takeover`。
- `lib/client.js`：浏览器端 lazy-CJS bundle（无需构建），全部使用 dsh 原生组件与 `--dsw-*` 设计变量：
  - 三栏工作台展示事项、事项简报、任务列表、动态流与任务详情；
  - 任务详情展示机器检查逐项结果、独立复核（摘要/证据/问题/历史复核次数/打开复核会话）、返工与重试记录、结案摘要（核对结论、证据、遗留问题）与交付物；
  - 旧 Session 面板显示调度任务及核对/复核摘要。
- `cordis.patch.yml`：dsh bundle patch，插入全局调度服务行、`coordinator` 主控 preset 与只读 `reviewer` 复核 preset。

## 安装

不发布 npm；源码仓库为私有仓库 `njuboy11/dsh-plugin-dispatch`。在 dsh 主机上任选其一：

```sh
# 1) 从本地目录/链接安装为 profile bundle（建议与正式薄版分目录，避免影响现有实例）
dsh plugin --profile <profile> add /path/to/dsh-plugin-dispatch

# 2) 从 GitHub 私有仓库安装（需要该机器有对应 GitHub 访问权限）
dsh plugin --profile <profile> add github:njuboy11/dsh-plugin-dispatch#feat/full
```

安装后重启对应 dsh 实例；profile 的 bundle 列表会包含 `dsh-plugin-dispatch`，其 `cordis.patch.yml` 自动插入服务、主控 preset 与复核 preset。

如果不使用 bundle 安装，也可以把 `cordis.patch.yml` 的内容按 profile 实际路径合并进 profile 的 `cordis.patch.yml`（把 `name: dsh-plugin-dispatch` / `dsh-plugin-dispatch/coordinator` 换成绝对文件路径）。

## 配置

全局服务行 `dsh-plugin-dispatch` 的 `config`（均可在 profile patch 中覆盖）：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `taskProvider` | `deepseek-official` | 任务执行会话的模型 provider |
| `taskModel` | `deepseek-flash` | 任务执行会话的模型 |
| `taskReasoningEffort` | `max` | 任务执行会话的思考强度（设为空字符串则不传） |
| `taskPreset` | `standard` | 任务执行会话使用的 dsh preset |
| `coordinatorPreset` | `coordinator` | 主控 preset id |
| `reviewPreset` | `reviewer` | 只读复核 preset id |
| `reviewProvider` / `reviewModel` | 同任务模型 | 复核会话模型 |
| `reviewReasoningEffort` | 同任务思考强度 | 复核会话思考强度 |
| `maxConcurrentTasks` | `2` | 同时运行的任务上限（超过则排队） |
| `maxRetries` | `2` | 执行失败后的自动重试次数上限 |
| `maxReworks` | `2` | 返工次数上限（主控返工与自动返工共用，超限停止并上报） |
| `maxTasksPerCoordinator` | `20` | 单个主控未完结任务上限 |
| `reviewTimeoutMs` | `300000` | 等待独立复核完成的超时（毫秒） |
| `deliveryRetryMs` | `300` | 待投队列重试基础间隔（毫秒） |
| `reportMaxChars` | `8000` | 单次回报文本最大字符数 |
| `taskTimeoutMs` | `1800000` | 等待任务会话完成的超时（毫秒） |
| `stateFile` | `$DSH_HOME/storages/dsh-plugin-dispatch/state.json` | v3 状态文件路径 |
| `legacyStateFile` | 与 `stateFile` 同目录的 `tasks.json` | 旧薄版状态文件，仅用于首次迁移读取 |
| `spacesDir` | 与 `stateFile` 同目录的 `spaces/` | 各事项 `context.md` 目录 |
| `activityLimit` | `500` | 动态流最多保留条数 |
| `maxDeliverablesPerTask` | `50` | 单任务最多登记交付物数量 |

主控会话使用用户当前会话的模型；在 Web UI 新建会话时选择「主控模式」即可。复核会话强制使用只读 `reviewer` 预设与配置的复核模型。

## 事项与 `context.md`

事项（space）包含名称、整体目标、可选关联项目（路径/仓库/项目名）和一份 `context.md`。`context.md` 固定包含七个二级章节（顺序固定）：

```markdown
# 事项名

## 最新进展
## 推进建议
## 约定
## 已定事项
## 进展
## 待定问题
## 下一步
```

主控可以整份重写，也可以只更新某几节（`updates: [{ section, content, append? }]`；`append=true` 追加）。所有任务必须归属事项，未传 `space_id` 时自动归入「收件箱」。

## 任务状态机

| 状态 | 含义 | 允许迁移到 |
| --- | --- | --- |
| `queued` | 排队等待并发槽位 / 等待重试或返工 | `running`、`stopped`、`cancelled`、`taken_over` |
| `running` | 执行会话运行中 | `verifying`、`queued`（失败自动重试）、`stopped`、`cancelled`、`taken_over` |
| `verifying` | 已回报，等待主控核对 / 复核 / 返工 | `queued`（返工）、`closed`、`stopped`、`cancelled`、`taken_over` |
| `closed` | 主控核对后结案（终态） | — |
| `cancelled` | 已取消（终态） | — |
| `stopped` | 已停止（重试用尽/返工超限/手动/恢复失败），可续跑或接手 | `queued`（resume）、`cancelled`、`taken_over` |
| `taken_over` | 主控接手，核对/修复后结案 | `closed`、`cancelled` |

补充规则：

- 任务结束（`turn/end` completed）后自动运行机器检查并写入 `verification`，随后进入 `verifying` 并把 `[任务回报]` 入队投递；
- 执行失败（cancel/异常/超时等）自动按 `maxRetries` 重试：本轮失败记入 suppressed 报告与 `task.retry` 动态，`runner` 回到 `queued` 开启下一轮；用尽后进入 `stopped(retries_exhausted)` 并投递失败回报；
- `verifying` 调用 `assignment_send` 视为返工，递增 `reworkCount` 并记录 `reworkHistory`，超限进入 `stopped(rework_limit)` 并发 `[任务停止]`；
- 自动复核 `auto_rework=true` 时复核不通过直接按上述规则自动返工；超限同样停止并上报；
- 结案门禁：只能在 `verifying` 或 `taken_over` 调用 `assignment_summary`。`verifying` 要求本轮回报已投递、没有 running/failed 的当前复核、机器检查重跑不失败；`conclusion` 必填，`evidence` 至少一条，`open_issues` 可为空数组。核对信息写入 `verification.manual`；
- 稳定性：重试计数在成功后仍保留累计值（方便工作台显示）；续跑（resume）重置重试/返工计数。

## 重启恢复与待投队列

- 待投通知持久化在 `state.json` 的 `pendingDeliveries`（`task_report / review_result / task_stopped`），已成功送达的交付键保存在 `deliveredKeys`（上限 2000）；
- 主控忙（`agent.status === 'running'`）时通知保留队列并标记 `queuedWhileBusy`；主控空闲/上线后，同一主控的多条待投通知合并为一条以 `[任务回报]` 开头的消息，内含每条交付键与原文；
- dsh 重启加载状态时：
  - `running` 任务转为 `queued(restart_recovery)`，轮次 +1，生成恢复提示词；启动恢复阶段用 `ctx.agents.resume` 恢复原执行会话并续跑；恢复失败则明确转为 `stopped(resume_failed)` 并发送 `[任务停止]`，之后可用 `assignment_resume` 续跑（必要时新建会话兜底）；
  - `verifying` 中未完成的复核会话也会尝试恢复；
  - 已持久化但未送达的回报会补投；发送前写入 `attemptedAt`，重启后扫描主控会话日志中的交付键避免崩溃重发造成重复。

## 数据与迁移

- v3 状态文件（默认 `state.json`）：`version: 3`，保存 `spaces`、`tasks`、`activity`、`pendingDeliveries`、`deliveredKeys`。
- 事项简报：`spaces/<spaceId>/context.md`，直接落盘，可被主控工具读写。
- 启动时兼容迁移旧版 `tasks.json` 与 v2 状态；旧 `tasks.json` 不被修改或删除。

## 与后续批次的接口

- `apiVersion: 1` 的 `/api/dsh-plugin-dispatch/workbench` 响应已独立包含 `spaces / tasks / activity / summary / pendingDeliveries`，可增字段而不破坏前端。
- 任务记录包含 `checks / verification（checks、review、reviewHistory、manual）/ reworkHistory / statusHistory / retryCount / reworkCount / resumeCount / stopReason / queueReason` 等字段。
- 动态流条目带 `spaceId` 与 `taskId`，已记录 `task.verification / task.retry / task.rework / task.stopped / task.recovering / review.started / review.completed / review.error / task.closed` 等事件。
