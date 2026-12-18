# dsh-plugin-dispatch

在 dsh（0.3.0-rc.3）上实现「高级模型主控 + 次等模型执行」的完整版调度插件（Batch 1–7，单 Bunny 主对话 + 右侧「Bunny 工作台」+ Bunny 模型设置）：

- **Batch 1**：主控 preset、事项（space）与七章节 `context.md` 简报、独立执行会话（默认 `deepseek-official/deepseek-flash` + `reasoningEffort: max`）、`[任务回报]` 自动回主控、原生工作台（事项/简报/任务详情/动态流/打开任务或复核会话）。
- **Batch 2**：完成标准的机器检查（任务结束时自动运行，写入 `verification`）、核对门禁（回报送达 + 必须给出 conclusion、至少一条 evidence、open_issues；机器检查/独立复核不得失败或进行中才能结案）、独立只读复核（`reviewer` preset，仅 read/glob/grep）、返工（主控 `assignment_send` 或复核 `auto_rework`）与返工上限、遗留问题、核对/返工记录在工作台与动态流展示。
- **Batch 3**：完整任务状态机（`queued / running / verifying / closed / stopped / cancelled / taken_over`，迁移规则由宿主强制校验）、执行失败自动重试（上限可配）、`stopped` 可续跑/接手、待投回报队列落盘（`pendingDeliveries` + `deliveredKeys`）、主控忙时排队并在空闲后**合并为一条 `[任务回报]`** 投递、dsh 重启后恢复运行中任务（`ctx.agents.resume`，失败则明确标记 `stopped(resume_failed)` 并发送 `[任务停止]`，可用 `assignment_resume` 续跑/新建会话兜底）、未送达回报补投且按交付键去重。
- **Batch 4**：原生工作台写操作（新建/编辑事项、编辑保存 `context.md`、任务停止/取消/续跑/返工/标记完成，经带认证的 `POST /api/dsh-plugin-dispatch/actions` 落盘，失败明确提示）、记忆账本（纠正/约束/待答问题三类，主控 `memory_add/update/close/list` 工具，工作台查看）、定时提醒与周期任务（主控 `schedule_create/list/cancel` 工具，到点作为新一轮唤醒主控，主控忙/离线时持久排队不打断，落盘且重启不丢、错过只补一次）、任务报告文件（默认 `report-<taskId>.md`，自动追加存在性检查并读取内容进回报与工作台）与结案交付物登记（`path` 必填、结案时校验文件存在，缺失拒绝结案）、dsh 原生问卷（主控使用 `ask_user_question` / `ctx.userQuestions` 发起并拿回结构化回答）、并行任务（多任务独立会话/报告/检查互不干扰）。
- **Batch 5（单 Bunny）**：全局唯一 Bunny 主对话（持久化在 state 的 `bunny` 字段，左栏「Bunny」入口首次点击创建、之后再点仍打开同一会话，dsh 重启后入口仍指向同一会话）；新建会话预设选择器隐藏「主控模式」，`sessionController.create` 拒绝再创建主控预设并防止复用 Bunny 会话；取消侧栏「调度工作台」独立页，工作台改为 Bunny 主对话右侧可收起/展开的「Bunny 工作台」面板（默认展开、记住上次收起状态，原有事项/任务/简报/动态/记忆/提醒/写操作全部保留）。
- **Batch 6（Bunny 设置与模型同步）**：右侧「Bunny 工作台」顶部新增「Bunny 设置」入口与弹窗（模型区）：「Bunny 助手模型」（主模型）与「任务模型」均可选择模型 + 思考强度，任务模型支持「恢复默认」。助手模型保存后同步到 Bunny 主对话后续轮次，并写入 state 的 `modelSettings.main`；Bunny 主对话输入框不再提供模型选择控件，只显示当前助手模型徽标（悬浮显示助手模型/任务模型两行），模型只能在 Bunny 设置中修改；任务模型保存/恢复默认后写入 state 的 `modelSettings.task`，立即同步所有未结案旧任务（`queued / running / verifying / stopped`）的记录、运行中任务/复核会话（已有会话级覆盖的除外），并在之后新建、续跑、返工、恢复的任务/复核会话上显式应用新模型；已结案/取消/接管任务保留历史模型显示。右侧任务会话输入框提供任务会话级模型选择控件：默认跟随设置任务模型，可只为该会话单独选模型，会话级覆盖写入 state 的 `taskSessionModels`，不改设置默认值、不改宿主全局默认模型、不影响其他任务会话或之后新建的任务；未单独设置的会话始终跟随设置任务模型；工作台标签在右侧栏固定不可关闭（无关闭按钮，中键/快捷键/右键菜单均无法关闭；「全部标签」下拉行可切换标签，并提供与右键一致的行内关闭操作）。
- **Batch 7（运行器空转与超时兜底）**：`watchTask` 按本轮 followup 的消息 id 绑定目标 turn（外部注入多 turn 不串轮），`reply` 只取目标 turn 最后一条 assistant 消息的文本（末条无 text 即空，不再回退旧 step/turn）；`turn/end completed` 时若末条 assistant 既无非空 text 也无 tool-call，判定为模型回合空转，不置 `completed`/不跑检查/不报 `(无文本回复)`，向同一会话自动续跑（提示说明空转并要求先把已整理内容落盘、分步补全），每轮最多 2 次且不占返工/重试配额，超限才以 `empty_turn` 失败；空转诊断（模型、responseId、reasoning 是否含 DSML 标记）写入活动流与日志。`buildInstruction` 及重试/返工/续跑/恢复/空转续跑提示末尾统一追加交付协议（先 write 主报告与 `report.md` 骨架、每完成一节立即 `edit/apply_patch` 落盘、每步必须有工具调用或正文、结束前用 `bash` 核对文件/标题/关键词再写最终回复），保留原绝对路径、工作目录与检查清单。任务总超时默认 90 分钟，新增无进展超时（默认 15 分钟无新事件，有新事件续期）；超时先请求中止/等待当前 turn 结束再失败重试，不向忙会话重叠追加 retry；失败类型区分 `empty_turn` / `timeout` / `model_error`，回报、工作台、活动流与日志显示明确原因。

## 组成

- `lib/index.js`：宿主插件，提供 `dispatch` 服务（事项、任务状态机、机器检查、独立复核、返工/重试、持久化投递队列、重启恢复、动态流、记忆账本、定时提醒/周期任务、任务报告文件与交付物校验、HTTP API）：
  - v6 状态持久化到 `state.json`（`version: 6`，`spaces / tasks / memories / reminders / activity / pendingDeliveries / deliveredKeys` 加上 `bunny: { sessionId, createdAt, updatedAt } | null`、`modelSettings: { main: { provider, model, reasoningEffort } | null, task: { provider, model, reasoningEffort } | null }` 与可选的 `taskSessionModels: { [sessionId]: { provider, model, reasoningEffort } }`（仅存在会话级覆盖时写入））；每个事项的 `context.md` 是磁盘上的真实文件；
  - 自动迁移旧薄版 `tasks.json` 与 v2/v3/v4/v5 状态（v4→v5 补齐 `bunny: null`，v5→v6 补齐 `modelSettings: { main: null, task: null }`，保留全部旧数据与既有 `bunny` 会话）；旧状态名 `completed → verifying`、`failed → stopped(legacy_failed)`、`interrupted → stopped(legacy_interrupted)`；
  - 全局唯一 Bunny 主对话由 `agents.create`（`coordinator` 预设、默认取工作区/配置 `bunnyWorkspaceId` 目录）创建并 `sessionTitle.rename('Bunny')`；`requireCoordinator` 只接受该会话 id；通过 Cordis 注入包装 `agentPresets.remoteExportList/select` 与 `sessionController.create`，隐藏并禁止再开第二个主控；
  - 任务执行会话用 `ctx.agents.create` + `agentPresets.mount` 创建，重启恢复用 `ctx.agents.resume`；任务默认 `standard` 预设、`deepseek-official/deepseek-flash` + `effort=max`；
  - 独立复核会话用独立只读 `reviewer` 预设（`dsh-tool-fs` 关闭 write/edit/applyPatch，只读 + 搜索；不挂 bash）；
  - 回报投递：主控在线空闲时立即投递；主控忙时标记 `queuedWhileBusy` 等待；离线/重启期间留在磁盘队列；空闲或重启恢复后按 coordinator 合并为一条带交付键的 `[任务回报]` / `[复核回报]`；发送前落盘 `attemptedAt` 并扫描主控会话日志按交付键去重；
  - HTTP API：`GET /api/dsh-plugin-dispatch/workbench`（`apiVersion: 2`，含 `spaces`（含 `sections` 与 `contextContent`）、`tasks`、`memories`、`reminders`、`activity`、`summary`、`pendingDeliveries`、`bunny`）、`GET /api/dsh-plugin-dispatch/bunny`（返回 `{ ok, bunny, sessionId }`）、`GET /api/dsh-plugin-dispatch/bunny-settings`（返回当前主模型/任务模型、默认值、`bunnySessionId`、`taskSessions`、`taskSessionModels` 与可用模型目录 `catalog`，含每个模型的思考档位）、`GET /api/dsh-plugin-dispatch/tasks?sessionId=<主控会话 ID>`（可按 `spaceId` 过滤）以及带认证的 `POST /api/dsh-plugin-dispatch/actions`（工作台写操作、`bunny_ensure`、`bunny_set_main_model / bunny_set_task_model / bunny_clear_task_model / task_session_set_model`，`auth: 'required'`，1MB 请求体上限，JSON 错误 400/404 携带明确 `error`）。
- `lib/checks.js`：机器检查。支持 `file_exists / file_contains / file_not_contains / heading_contains`（兼容 `exists / contains / not_contains / title_contains` 等别名）；路径相对任务 `cwd`；`heading_contains` 支持 Markdown ATX 与 setext 标题；`case_sensitive: false` 可忽略大小写；最多 50 项，单文件 32MB。
- `lib/review.js`：只读复核提示词与复核回复解析（优先解析 fenced JSON / 平衡 JSON，兜底纯文本 verdict）。输出 `{ status: passed|failed|error, summary, evidence, issues }`。
- `lib/context.js`：`context.md` 纯函数工具。固定七章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步；支持整份重写或按章节替换/追加，章节名兼容英文别名。
- `lib/coordinator.js`：只挂载在主控 preset 中的插件：中文主控提示词 + 二十一个工具：
  - 事项：`space_create / space_update / space_list / space_context_read / space_context_write`；
  - 任务：`assignment_create`（含 `checks`、`report_path`）、`assignment_send`、`assignment_review`、`assignment_summary`（必填 `conclusion / evidence / open_issues`；`deliverables` 每项 `path` 必填并校验存在）、`assignment_list`、`assignment_cancel`、`assignment_stop`、`assignment_resume`、`assignment_takeover`；
  - 记忆账本：`memory_add / memory_update / memory_close / memory_list`；
  - 提醒与周期任务：`schedule_create / schedule_list / schedule_cancel`；
  - 主控还使用 dsh 原生 `ask_user_question`（`cordis.patch.yml` 中 `tool-ask-user` 显式 `mode: legacy` 阻塞等待回答）向用户发问卷。
- `lib/client.js`：浏览器端 lazy-CJS bundle（无需构建），全部使用 dsh 原生组件（`P.Modal / P.Input / P.Button / P.Tag` 等）与 `--dsw-*` 设计变量：
  - 左栏 `sidebar.panellist` 注册「Bunny」入口（位于「插件」「自动化任务」上方），点击调用 `bunny_ensure` 并在会话列表就绪后 `uiWorkspace.openSession`，不再注册独立 `main` 工作台面板或侧栏「调度工作台」按钮；入口复用宿主面板行：`usePanelInfo` 的 `activePanelId`（与宿主 `PanelRow` 同源）与 `useSessions` 的 `retainedBy.mainView` 判定 Bunny 板块为当前板块时，在宿主 `.panelEntry` 外层同步宿主激活类 `.panelEntryActive`、`aria-current="page"` 与 `--dsw-alias-interactive-bg-hover` 灰底（与「插件」「自动化任务」选中态一致），切到其他板块或会话恢复普通样式；点击后自动收起左侧栏与图标不变；
  - 通过 `sidebarRightTabs.register` + `sidebar.right.pane.tab/.title` 把工作台渲染在 Bunny 主对话右侧（标题「Bunny 工作台」，原生右侧栏收起/展开与 localStorage 记忆状态；默认展开，已有 tab 时不重复展开以保留收起状态）；工作台标签固定不可关闭：CSS 隐藏其关闭按钮（含浮动面板），并包装右侧栏 `closeIn / close / closeTarget / menuTabs` 服务方法拦截中键、快捷键与右键菜单，右键菜单关闭项禁用、「关闭其他/右侧」排除工作台标签；「全部标签」下拉行仍点击切换标签，每行前有类型/格式图标（工作台为 Phosphor 兔子、任务会话统一为 Phosphor `chat-circle-dots`、资料标签按工作台 `wbAssetKind` 映射使用对应的 Phosphor 文件图标，16px 不压缩，标题超长仍省略号），每行末尾另有「⋯」操作入口，弹出与标签右键逐项一致的三项（「关闭」「关闭其他标签页」「关闭右侧标签页」，含禁用/出现条件与工作台固定不可关规则）；执行这些菜单项不会切换标签、也不会关闭「全部标签」下拉；任务会话、资料等标签照常可关；
  - 右侧栏标签标题：任务会话标签（宿主 `subagentchat` 资源标签）通过 `priority: -1` 注册同名 `sidebar.right.pane.tab.title` 槽接管标题显示，按标签 `contentId` 解析会话 ID 并读取工作台任务记录的 `taskSessionId → title` 映射；打开、切换标签、刷新页面、右栏收起/展开以及宿主更新会话标题之后都保持任务名，工作台任务记录标题变化后标签与「全部标签」下拉同步更新，取不到任务名时退回宿主原标签标题；资料标签显示文件名（含扩展名，不含路径、标题或摘要），自建链接预览标签同样优先取 URL 文件名并在取不到时退回原显示；「全部标签」下拉读取渲染后的标签标题，与标签条一致；
  - 右侧栏标签栏布局：标签间距收紧为 4px、标签左内边距收紧为 4px；「Bunny 工作台」标题前兔子图标 16px（来源与左栏一致）并禁止压缩，任何宽度与标签数下都完整可见，且移除该标签标题的关闭按钮遮罩淡出；右侧栏标签标题内所有图标 `flex:none`，拥挤时不会缩小消失；工作台标签固定在标签栏最左且不参与收缩（`flex-shrink:0`），其他标签优先压缩/被挤出，滚动时 sticky 固定并自动校正滚动位置，只有栏宽不足以同时容纳工作台与其他标签时才允许当前标签覆盖其标题，兔子图标始终完整可点；
  - 工作台事项展开区：「最新进展」区块默认折叠为一行可点击标题（带展开箭头，`data-dispatch-space-progress-toggle`），点击才展开显示 `context.md` 的 `## 最新进展` 原文，再点收起；收起事项行后再次展开恢复默认折叠；事项展开区的「资料」分组默认收起，只显示分组标题行（标题、箭头、「全部」入口保持原样），点击才展开、再点收起；「进行中 / 待办 / 已结束」分组保持默认展开；事项行本身（名称 / 任务数 / 相对时间 / 置顶 / 「…」菜单）、分组内容、事项详情页、动态与设置均未改动；
  - 输入框模型座：只对 Bunny 主对话渲染只读助手模型徽标（悬浮提示「助手模型：… / 任务模型：…」，两者来自 Bunny 设置），并在其输入框卡片内隐藏宿主原生模型槽；对其他普通会话不渲染任何插件控件、不改宿主模型选择器；
  - 右侧面板适配窄栏布局：横向事项 chips + 横向滚动 tabs（任务 / 事项简报 / 动态流 / 记忆账本 / 定时提醒）+ 任务列表与任务详情切换（带返回按钮），保留全部写操作与 `data-dispatch-*` 测试属性；
  - 写操作：新建/编辑事项模态框（名称、目标、关联项目）、编辑完整 `context.md` 模态框、任务操作区（停止/取消/续跑/返工反馈/标记完成），失败在表单/操作区显示明确错误并回滚忙碌状态；
  - 任务详情展示机器检查逐项结果、独立复核（摘要/证据/问题/历史复核次数/打开复核会话）、返工与重试记录、结案摘要（核对结论、证据、遗留问题）、任务报告文件（路径/存在性/大小/内容）与交付物（校验状态/大小/校验时间/解析路径）；
  - 记忆账本按纠正/约束/待答问题分组展示（含状态、备注、关闭说明、关联事项）；定时提醒展示一次性/周期任务状态、下次或计划时间、触发次数与送达时间；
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
| `bunnyWorkspaceId` | 空 | 可选：指定 Bunny 主对话所属 workspace id；为空时按 `process.cwd()` 匹配，再退到首个 workspace |
| `reviewPreset` | `reviewer` | 只读复核 preset id |
| `reviewProvider` / `reviewModel` | 同任务模型 | 复核会话模型 |
| `reviewReasoningEffort` | 同任务思考强度 | 复核会话思考强度 |

> 任务模型与复核模型在运行时可通过「Bunny 设置」修改；`modelSettings.task` 为空时使用上表配置默认值，恢复默认即清空覆盖。覆盖存在时复核模型跟随任务模型；恢复默认后任务与复核分别回到 `task*` / `review*` 默认值。主模型通过 `modelSettings.main` 覆盖 Bunny 主对话模型；为空时新 Bunny 会话跟随 dsh 当前全局默认模型，已有 Bunny 会话从原生会话模型投影读取。
| `maxConcurrentTasks` | `2` | 同时运行的任务上限（超过则排队） |
| `maxRetries` | `2` | 执行失败后的自动重试次数上限 |
| `maxReworks` | `2` | 返工次数上限（主控返工与自动返工共用，超限停止并上报） |
| `maxTasksPerCoordinator` | `20` | 单个主控未完结任务上限 |
| `reviewTimeoutMs` | `300000` | 等待独立复核完成的超时（毫秒） |
| `deliveryRetryMs` | `300` | 待投队列重试基础间隔（毫秒） |
| `reportMaxChars` | `8000` | 单次回报文本最大字符数 |
| `reportFileMaxBytes` | `524288` | 读取任务报告文件内容的最大字节数（超出截断） |
| `minReminderIntervalMs` | `1000` | 周期任务最小间隔（毫秒） |
| `maxRemindersPerCoordinator` | `100` | 单个主控未完成提醒/周期任务上限 |
| `taskTimeoutMs` | `5400000` | 单轮任务总超时（毫秒，默认 90 分钟） |
| `taskInactivityTimeoutMs` | `900000` | 无进展超时（毫秒，默认 15 分钟无新事件；有新事件自动续期） |
| `maxEmptyContinues` | `2` | 每轮模型回合空转时最多自动续跑次数（不占返工/重试配额） |
| `stateFile` | `$DSH_HOME/storages/dsh-plugin-dispatch/state.json` | v5 状态文件路径 |
| `legacyStateFile` | 与 `stateFile` 同目录的 `tasks.json` | 旧薄版状态文件，仅用于首次迁移读取 |
| `spacesDir` | 与 `stateFile` 同目录的 `spaces/` | 各事项 `context.md` 目录 |
| `activityLimit` | `500` | 动态流最多保留条数 |
| `maxDeliverablesPerTask` | `50` | 单任务最多登记交付物数量 |

唯一 Bunny 主对话由左栏「Bunny」入口创建/打开（模型优先取 Bunny 设置里的助手模型，否则取 dsh 当前默认模型；助手模型只能在 Bunny 设置中修改，主对话输入框仅显示只读徽标）；点击左栏「Bunny」入口会自动收起左侧栏，腾出助手对话 + 右侧工作台两栏空间，可用宿主侧栏展开按钮/快捷键恢复。新建会话预设选择器不再提供「主控模式」或只读 `reviewer` 复核预设（两者均为插件内部预设，`reviewer` 仅由独立复核会话按 id 挂载），也不能再创建第二个主控。任务模型与复核模型可在右侧工作台「Bunny 设置」中修改并持久化；复核会话强制使用只读 `reviewer` 预设与当前复核模型。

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

- 任务结束（目标 turn `turn/end` completed）时只检查该 turn 最后一条 assistant 消息：若无非空 text 也无 tool-call，判为模型回合空转（`task.empty_turn`，记录模型/responseId/reasoning 是否含 DSML 标记），自动向同一会话续跑最多 `maxEmptyContinues` 次（不跑检查、不报完成、不占重试/返工配额）；超限后以 `failureType=empty_turn` 失败；否则自动运行机器检查并写入 `verification`，进入 `verifying` 并把 `[任务回报]` 入队投递；`reply` 仅取目标 turn 末条 assistant 文本；
- 执行失败（cancel/异常/超时/空转超限等）自动按 `maxRetries` 重试：失败类型写入 `failureType`（`empty_turn` / `timeout` / `model_error`）与报告/活动流/工作台；本轮失败记入 suppressed 报告与 `task.retry` 动态，`runner` 回到 `queued` 开启下一轮；用尽后进入 `stopped(retries_exhausted)` 并投递失败回报；超时（总超时或无进展超时）会先中止并等待当前 turn 结束再失败/重试，避免与仍在运行的 turn 重叠；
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

## 工作台写操作

- 工作台所有写操作走 `POST /api/dsh-plugin-dispatch/actions`（dsh `webServer` 显式 `auth: 'required'`，未登录返回 401）；`handleHttp` 支持 1MB JSON 请求体，非 POST 返回 405，JSON 非法/校验失败返回 400，任务不存在返回 404，错误响应 `{ ok: false, error }`。
- Actions：`space_create`（name、goal 必填，可选 project）、`space_update`（name/goal/project 至少一项）、`context_save`（space_id、content 整份写入 `context.md`）、`task_stop`、`task_cancel`、`task_resume`（仅 stopped）、`task_rework`（仅 verifying，message 必填，source=user）、`task_complete`（verifying/taken_over；用户标记默认 conclusion=「用户在工作台标记完成」、evidence=「工作台操作：用户手动标记完成」）、`task_session_set_model`（session_id + provider/model/reasoningEffort，仅任务会话可用，写 `taskSessionModels` 覆盖并调用宿主 `sessionController.selectModel`，同时抑制宿主 `agentDefaultModel.saveSelection` 以免改全局默认模型）。
- 服务层使用 `*ByUser` actor 方法，不绕过状态机与所有权校验；所有状态迁移记录 `actor: 'user'` 与动态流事件；工作台成功后重新拉取快照。

## 记忆账本

- 三类：`correction`（纠正）、`constraint`（约束）、`open_question`（待答问题）；字段：`id / type / text / note / spaceId / status(open|closed) / createdAt / updatedAt / closedAt / closedNote`，持久化到 `state.json` 的 `memories`。
- 主控工具：`memory_add`（type/text 必填）、`memory_update`（改 type/text/note/space_id）、`memory_close`（关闭并可写 closedNote）、`memory_list`（按 type/status/space_id 过滤）。
- 动态事件：`memory.created / memory.updated / memory.closed`；工作台「记忆账本」tab 按三类分组展示全部条目（含全局与关联事项）。

## 定时提醒与周期任务

- `reminders` 持久化到 `state.json`；类型 `one_off`（必须 `delay_seconds` 或 `at`）与 `periodic`（必须 `interval_seconds`，可选首次延迟）；单主控未完成上限 `maxRemindersPerCoordinator`（默认 100），最小间隔 `minReminderIntervalMs`（默认 1000ms）。
- 主控工具：`schedule_create / schedule_list / schedule_cancel`；`schedule_create` 以主控身份创建，返回 `reminder_id / next_run_at / fire_count` 等。
- 到点 `fireReminder`：更新 `fireCount / lastFiredAt / nextRunAt`（周期任务若错过多个周期只补一次并跳到下一未来槽位），记 `reminder.fired` 动态，然后把 `[定时提醒]` 或 `[周期任务]` 报告入持久投递队列（kind `reminder / periodic_task`，交付键 `reminder:<id>:<scheduledFor>`，带 `reminderId`）。
- 投递复用主控忙/离线持久队列：主控忙或离线时不打断当前回合（不使用 steer），空闲/上线后按序投递；`markDeliveryDelivered` 回写提醒的 `lastDeliveredAt / deliveryCount / lastDeliveryKey`。重启后 `scheduleAllReminderTimers` 重新排期，错过的触发补一次，周期任务继续运行；`dispose` 清理定时器。取消提醒会清定时器与未投递队列项。

## 任务报告文件与交付物

- `assignment_create` 支持 `report_path`（默认 `report-<task_id>.md`，相对任务 cwd 或绝对路径）；系统自动追加 `file_exists` 报告文件检查（label「任务报告文件」），任务指令/重试/返工/续跑/恢复提示词均要求把完整报告写入该文件。
- 轮次结束读取报告文件（上限 `reportFileMaxBytes`，超出截断）写入 `report.file`（path/resolvedPath/exists/size/content/truncated/error），回报文本包含报告文件路径与内容，工作台展示报告文件块。
- 结案 `assignment_summary` 的 `deliverables` 每项 `{ name, path, note }`，`path` 必填；`validateDeliverables` 按任务 cwd 解析并 `fs.statSync` 校验，缺失时抛出「交付物校验失败，不能结案：…」并保持任务原状态；通过时登记 `resolvedPath / exists / size / isDir / checkedAt / error`，工作台显示校验标签、大小与时间。

## 问卷

- 主控需要用户决策时使用 dsh 原生 `ask_user_question` 工具（`tool-ask-user` 显式 `config.mode: legacy`），内部走 `ctx.userQuestions.ask` 阻塞等待，由 dsh 原生 UI 渲染问题卡片并回传结构化 `{ answers: [{ id, selected, custom? }] }`；工具结果直接回到主控对话。
- 主控忙或离线时任务回报、复核回报与提醒仍进入持久队列，不通过 steer 打断主控回合；问卷回答走原生卡片提交，不阻塞其他会话。

## 并行任务

- `assignment_create` 连续派发多个独立任务时，任务各自拥有独立执行会话（`taskSessionId`）、报告文件、机器检查与轮次记录；调度器按 `maxConcurrentTasks`（默认 2）并行启动，超出上限的任务保持 `queued`，任一任务完成/取消/停止后自动补位。
- 各任务回报按交付键独立投递与去重；并行任务之间文件、报告、检查、返工/重试计数互不共享。

## Bunny 设置（模型）

- 入口：右侧「Bunny 工作台」顶部齿轮按钮「Bunny 设置」（`data-dispatch-settings-trigger`；弹窗根 `data-dispatch-settings-dialog`）。
- 模型区两行：
  - **Bunny 助手模型**（描述「Bunny 自己对话用的模型（主模型）」）：模型 + 思考强度选择器；保存通过宿主 `sessionController.selectModel` 写到 Bunny 主对话会话（对后续轮次生效，沿用 dsh 原生语义同步宿主全局默认模型）并记录到 `state.modelSettings.main`。插件包装 `sessionController.selectModel` 拒绝主对话输入框等非设置入口对 Bunny 会话选模型；Bunny 主对话输入框不再显示宿主模型控件，只显示当前助手模型只读徽标（`data-dispatch-bunny-assistant-model`），悬浮显示「助手模型：… / 任务模型：…」。
  - **任务模型**（描述「Bunny 派发的任务用的模型」）：模型 + 思考强度选择器；保存记录到 `state.modelSettings.task`，写入所有未结案旧任务（`queued / running / verifying / stopped`）中**没有会话级覆盖**的记录，对当前存活的任务/复核会话调用 `agent.model.select(...)`（跳过已有会话级覆盖的任务会话；复核仍跟随任务模型），并在后续 `createTaskAgent / resumeTaskAgent / runReview / recoverReview` 中显式应用（同时覆盖旧任务会话里已记录的旧模型选择，除非该任务会话有单独覆盖）；「恢复默认」清空覆盖并恢复 config 默认任务/复核模型。已结案/取消/接管任务保留历史模型字段。
- 任务会话模型（右侧栏任务会话输入框）：`conversation.input.right` 槽内渲染插件模型选择控件（`data-dispatch-task-model-select`，按 provider 分组列出 catalog 模型），并在该任务会话输入框卡片内隐藏宿主原生模型槽；默认显示/使用设置任务模型（未单独设置过的会话始终跟随设置任务模型），用户选择后通过 `task_session_set_model` 只覆盖该会话并持久化到 `state.taskSessionModels[sessionId]`，不改设置默认值、不改宿主全局默认模型、不影响其他任务会话与之后新建的任务；重开标签或刷新后保留；任务会话被重建（如续跑替换会话）时清理旧会话覆盖。Bunny 助手主对话输入框只读不提供模型选择，任务模型选择只在任务会话输入框与 Bunny 设置弹窗中。
- 模型目录来自宿主 `llm` / `modelController.catalog()`，每个模型的思考档位来自 catalog 的 `reasoning.efforts`；非法或不存在的模型会被宿主 400 拒绝且不改变设置。
- 非 Bunny / 非任务会话的输入框保持宿主原生模型选择器不变（只在包含插件控件的 composer card 内隐藏宿主模型槽）。

## 数据与迁移

- v6 状态文件（默认 `state.json`）：`version: 6`，保存 `spaces`、`tasks`、`memories`、`reminders`、`activity`、`pendingDeliveries`、`deliveredKeys`、`bunny`（`{ sessionId, createdAt, updatedAt } | null`）、`modelSettings`（`{ main, task } | null` 覆盖）与可选的 `taskSessionModels`（`{ [sessionId]: selection }`，仅存在任务会话级覆盖时写入）；v5 状态自动升级补齐 `modelSettings: { main: null, task: null }`（保留原 `bunny`），v4 状态升级补齐 `bunny: null`，旧数据不丢。
- 事项简报：`spaces/<spaceId>/context.md`，直接落盘，可被主控工具与工作台读写。
- 启动时兼容迁移旧版 `tasks.json` 与 v2/v3 状态；旧 `tasks.json` 不被修改或删除。

## 与后续批次的接口

- `apiVersion: 2` 的 `/api/dsh-plugin-dispatch/workbench` 响应包含 `spaces / tasks / memories / reminders / activity / summary / pendingDeliveries / bunny`，可增字段而不破坏前端；`/api/dsh-plugin-dispatch/bunny` 提供 `{ ok, bunny, sessionId }`；`/api/dsh-plugin-dispatch/bunny-settings` 提供 `{ main: {saved,effective}, task: {saved,effective,default}, catalog }`。
- 任务记录包含 `checks / reportPath / verification（checks、review、reviewHistory、manual）/ reworkHistory / statusHistory / retryCount / reworkCount / resumeCount / stopReason / queueReason / deliverables` 等字段；交付物条目含 `resolvedPath / exists / size / isDir / checkedAt / error`。
- 动态流条目带 `spaceId` 与 `taskId`，已记录 `task.verification / task.retry / task.rework / task.stopped / task.recovering / review.started / review.completed / review.error / task.closed / space.created / space.updated / context.updated / memory.created / memory.updated / memory.closed / reminder.scheduled / reminder.fired / reminder.cancelled` 等事件。
