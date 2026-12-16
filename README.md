# dsh-plugin-dispatch

在 dsh（0.3.0-rc.3）上实现「高级模型主控 + 次等模型执行」的完整版调度插件（Batch 1）：主控 preset 用用户当前会话的模型运行，通过工具管理事项（space）和七章节 `context.md` 简报，把任务派发给独立的执行会话（默认 `deepseek-official/deepseek-flash` + `reasoningEffort: max`，可配置）；任务结束后自动把 `[任务回报]` 作为新一轮消息送回主控会话（主控正忙时排队，不丢失、不重复投递），主控核对后用 `assignment_summary` 结案并可登记交付物。Web UI 内置原生三栏工作台，展示事项、事项简报、任务列表与详情、动态流，并可打开任务会话。

当前版本聚焦「事项 + 完整工作台」：核对门禁、完整状态机与重启恢复、持久化回报队列、记忆/提醒/并行/问卷等留待后续批次，接口已预留（见文末）。

## 组成

- `lib/index.js`：宿主插件。提供 `dispatch` 服务（事项、任务、交付物、动态流控制器）：
  - 持久化 v2 状态到 `state.json`（事项、任务、交付物、动态流）；每个事项的 `context.md` 是磁盘上的真实文件；
  - 自动迁移旧薄版的 `tasks.json`：旧任务归入 `s-legacy`「历史任务」事项，旧文件只读不改写；
  - 用 `ctx.agents.create` + `agentPresets.mount` 创建独立任务会话（预设默认 `standard`，模型默认 `deepseek-official/deepseek-flash` + `effort=max`）；每个任务必须归属事项，`assignment_create` 未指定时归入「收件箱」；
  - 监听/读取任务会话的 `turn/end` 与 `assistant/message`，用 `agent.followup()` 把 `[任务回报]` 投递给主控会话（主控正忙时 followup 会排到当前 turn 结束后的新 turn；主控不在线时进内存队列，`agent/created` 时补投；用 `taskId:round:reportIndex` 去重）；
  - 提供只读 API：`GET /api/dsh-plugin-dispatch/workbench`（`apiVersion: 1`，返回 `spaces`（含 `sections`）、`tasks`、`activity`、`summary`）和 `GET /api/dsh-plugin-dispatch/tasks?sessionId=<主控会话 ID>`（可按 `spaceId` 过滤）。
- `lib/context.js`：`context.md` 纯函数工具。固定七章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步；支持整份重写或按章节替换/追加，章节名兼容英文别名。
- `lib/coordinator.js`：只挂载在主控 preset 中的插件：中文主控提示词 + 十个工具：
  - 事项：`space_create / space_update / space_list / space_context_read / space_context_write`；
  - 任务：`assignment_create / assignment_send / assignment_summary / assignment_list / assignment_cancel`。
- `lib/client.js`：浏览器端 lazy-CJS bundle（无需构建），全部使用 dsh 原生组件（`Button / Tag / StateDot / SegmentedTabs / MarkdownText` 等）与 `--dsw-*` 设计变量：
  - 侧栏入口 + 全局面板 `dispatch-workbench`（三栏：事项列表 / 任务列表+事项简报+动态流 / 任务详情），展示任务指令、完成标准、轮次回报、结案摘要、交付物与「打开任务会话」按钮；
  - 保留原 Session 面板活动机制（`调度任务`，order 260，位于「共享任务」与「后台任务」之间），显示本会话调度任务、事项与交付物。
- `cordis.patch.yml`：dsh bundle patch，插入全局调度服务行与主控 preset（id `coordinator`，名称「主控模式」）。

## 安装

不发布 npm；源码仓库为私有仓库 `njuboy11/dsh-plugin-dispatch`。在 dsh 主机上任选其一：

```sh
# 1) 从本地目录/链接安装为 profile bundle（建议与正式薄版分目录，避免影响现有实例）
dsh plugin --profile <profile> add /path/to/dsh-plugin-dispatch

# 2) 从 GitHub 私有仓库安装（需要该机器有对应 GitHub 访问权限）
dsh plugin --profile <profile> add github:njuboy11/dsh-plugin-dispatch#feat/full
```

安装后重启对应 dsh 实例；profile 的 bundle 列表会包含 `dsh-plugin-dispatch`，其 `cordis.patch.yml` 自动插入 `dsh-plugin-dispatch` 服务与 `coordinator` 主控 preset。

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
| `maxTasksPerCoordinator` | `20` | 单个主控同时运行中的任务上限 |
| `reportMaxChars` | `8000` | 单次回报文本的最大字符数 |
| `taskTimeoutMs` | `1800000` | 等待任务会话完成的超时（毫秒） |
| `stateFile` | `$DSH_HOME/storages/dsh-plugin-dispatch/state.json` | v2 状态文件路径 |
| `legacyStateFile` | 与 `stateFile` 同目录的 `tasks.json` | 旧薄版状态文件，仅用于首次迁移读取 |
| `spacesDir` | 与 `stateFile` 同目录的 `spaces/` | 各事项 `context.md` 的存放目录（`<spacesDir>/<spaceId>/context.md`） |
| `activityLimit` | `500` | 动态流最多保留条数 |
| `maxDeliverablesPerTask` | `50` | 单任务最多登记交付物数量 |

主控会话使用用户当前会话的模型；在 Web UI 新建会话时选择「主控模式」即可。主控派发任务后，任务会话会作为一个普通会话出现在 dsh 会话列表中（可在工作台或会话列表打开查看）。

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

主控可以整份重写，也可以只更新某几节（`updates: [{ section, content, append? }]`）；`append=true` 追加到该章节现有内容之后。所有任务必须归属事项，未传 `space_id` 时自动归入「收件箱」。

## 任务状态

`running` → `completed`（已回报待结案）或 `failed`；主控结案后为 `closed`；取消为 `cancelled`；dsh 重启时未完成任务标为 `interrupted`（本批不做自动恢复）。`assignment_list`、Session 面板与工作台显示这些状态。前端已为后续批次的 `queued / verifying / stopped / taken_over` 等状态预留标签映射。

## 数据与迁移

- v2 状态文件（默认 `state.json`）：`version: 2`，保存 `spaces`、`tasks`（含 `spaceId`、`deliverables`、`verification` 预留位）、`activity`。
- 事项简报：`spaces/<spaceId>/context.md`，直接落盘，可被主控工具读写。
- 启动时若发现旧版 `tasks.json` 且 `state.json` 尚未包含对应任务，会把旧任务迁移到 `s-legacy`「历史任务」事项，并生成初始 `context.md`。旧 `tasks.json` 不被修改或删除。

## 与后续批次的接口

- `apiVersion: 1` 的 `/api/dsh-plugin-dispatch/workbench` 响应已独立包含 `spaces / tasks / activity / summary`，可增字段而不破坏前端。
- 任务记录预留 `verification` 对象与 `deliverables` 数组；结案时可通过 `assignment_summary.deliverables` 登记交付物（名称、路径、说明）。
- 动态流条目带 `spaceId` 与 `taskId`，后续的核对门禁、记忆、提醒等可直接追加事件。
- 当前回报队列仍为进程内队列；持久化待投回报、自动恢复、完整状态机（排队/核对中/停止/接管）、核对门禁与返工、记忆/提醒/并行/问卷在后续批次实现。
