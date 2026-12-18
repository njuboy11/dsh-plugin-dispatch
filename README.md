# dsh-plugin-dispatch

面向官方 MiniMax Code 桌面端 dsh 环境的 Bunny 风格任务调度插件：由主控模型统筹、拆解和核对任务，把执行工作交给独立任务会话，并把执行结果作为新一轮回报送回主控。

当前公开发布版本为 `v0.1.0`（见 GitHub tag / Release）；`package.json` 中的 `version` 字段为 `0.6.0`（开发版本号），发行版本以 Git 标签与 Release 为准。本项目不发布到 npm。

## 功能概览

- **全局 Bunny 主对话**：每套 dsh 状态只有一个全局 Bunny 主对话；左栏「Bunny」入口创建/打开同一会话并自动收起左侧栏，选中时显示与宿主面板一致的选中态。新建会话时隐藏并禁止创建第二个主控预设。
- **右侧「Bunny 工作台」**：Bunny 主对话右侧可折叠/展开的固定标签（默认展开、记忆展开状态、不可关闭）；提供事项、任务列表与详情、事项简报、动态流、记忆账本、定时提醒，以及新建/编辑事项、编辑 `context.md`、停止/取消/续跑/返工/标记完成等写操作；提供横向 tabs 列表与任务/详情切换。
- **事项与 `context.md`**：每个事项包含名称、目标、可选关联项目和一份 Markdown 简报 `context.md`，固定七章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步；主控可整份重写或按章节更新/追加。
- **主控与独立任务会话**：`coordinator` 主控预设内置 21 个调度工具（`space_*`、`assignment_*`、`memory_*`、`schedule_*`）；任务默认使用 `standard` 预设、`deepseek-official/deepseek-flash` 与 `reasoningEffort=max` 在独立执行会话中运行，可在配置或工作台设置中调整。
- **状态机、检查与复核**：任务状态包括 `queued / running / verifying / closed / stopped / cancelled / taken_over`；任务完成后自动运行机器检查（`file_exists / file_contains / file_not_contains / heading_contains`），进入核对/复核流程。独立复核使用只读 `reviewer` 预设（仅读取与搜索，不写文件、不执行命令）。支持自动返工、失败重试、重试/返工上限、接手结案与结案门禁（结论、证据、遗留问题）。
- **持久投递与重启恢复**：回报、复核结果与提醒进入持久投递队列；主控忙或离线时不打断当前回合，待空闲/上线后合并投递并按交付键去重。dsh 重启后恢复运行中任务与未完成复核，未送达通知会补投；支持任务总超时、无进展超时与模型回合空转自动续跑。
- **报告与交付物**：任务使用报告文件（默认 `report-<taskId>.md`，可配置路径），插件自动追加报告存在性检查并在完成时读取内容；结案时校验报告与登记交付物在任务工作目录中真实存在，缺失则拒绝结案。工作台展示机器检查逐项结果、复核摘要/证据、返工与重试记录、结案摘要及交付物校验状态。
- **记忆、提醒与问卷**：支持记忆账本（纠正、约束、待答问题）、一次性提醒与周期任务（到点唤醒主控，主控忙时排队），以及 dsh 原生 `ask_user_question` 问卷交互。
- **模型设置**：工作台顶部「Bunny 设置」可配置 Bunny 助手模型与任务模型（模型 + 思考强度，任务模型支持恢复默认）；任务模型变更同步到未结案任务与后续任务/复核会话。任务会话输入框可只覆盖当前会话的模型，不改全局设置、其他会话或之后新建的任务。
- **右侧栏标签体验**：右侧标签栏收紧间距并固定「Bunny 工作台」在最左且不可关闭；任务会话标签显示任务名，资料标签显示文件名。「全部标签」下拉每行前显示类型/格式图标（工作台沿用 Phosphor 兔子，任务会话统一 `chat-circle-dots`，资料按格式映射 Phosphor 文件图标），行尾 `⋯` 提供与右键一致的三项关闭操作；点击行仍切换标签，菜单操作不会切换标签或关闭下拉。图标来自 Phosphor Icons（MIT）。

## 安装

运行环境：dsh `>=0.3.0-rc.3 <0.4.0`（官方 MiniMax Code 桌面端环境）、Node.js `^22.19.0 || >=24.0.0`。未发布到 npm，请从 GitHub `main` 或本地目录安装。

```sh
# 1) 从 GitHub main 安装为 dsh profile bundle
dsh plugin --profile <profile> add github:njuboy11/dsh-plugin-dispatch#main

# 2) 或从本地 clone / 目录安装
dsh plugin --profile <profile> add /path/to/dsh-plugin-dispatch
```

安装后重启对应 dsh 实例。profile 的 bundle 列表会登记 `dsh-plugin-dispatch`，其 `cordis.patch.yml` 会自动插入全局调度服务行、`coordinator` 主控预设与只读 `reviewer` 复核预设。

也可以不使用 bundle 安装，而是把 `cordis.patch.yml` 合并进 profile 的 `cordis.patch.yml`，并将其中的 `name: dsh-plugin-dispatch` / `dsh-plugin-dispatch/coordinator` 替换为本地绝对路径。

## 快速使用

1. 点击左栏「Bunny」入口，打开全局 Bunny 主对话与右侧「Bunny 工作台」。
2. 在「Bunny 工作台」顶部打开「Bunny 设置」，选择 Bunny 助手模型与任务模型（可选思考强度）。
3. 在主对话中让主控创建事项并维护 `context.md`，再派发任务；任务结束后回报回到主控，由主控核对、复核后结案。
4. 在右侧「Bunny 工作台」查看任务、资料、简报、动态、记忆与提醒；任务会话标签的输入框可按会话单独选择模型。

## 常用配置

全局服务行 `dsh-plugin-dispatch` 的 `config` 可在 profile patch 中覆盖（全部字段可选）：

- **模型与预设**：`taskProvider=deepseek-official`、`taskModel=deepseek-flash`、`taskReasoningEffort=max`、`taskPreset=standard`、`coordinatorPreset=coordinator`、`reviewPreset=reviewer`；`reviewProvider / reviewModel / reviewReasoningEffort` 默认跟随任务模型。`bunnyWorkspaceId` 为空时按当前工作目录匹配 workspace。
- **调度上限**：`maxConcurrentTasks=2`、`maxRetries=2`、`maxReworks=2`、`maxTasksPerCoordinator=20`、`maxRemindersPerCoordinator=100`、`minReminderIntervalMs=1000`、`maxDeliverablesPerTask=50`。
- **超时与报告**：`taskTimeoutMs=5400000`（90 分钟）、`taskInactivityTimeoutMs=900000`（15 分钟无新事件）、`maxEmptyContinues=2`、`reviewTimeoutMs=300000`、`deliveryRetryMs=300`、`reportMaxChars=8000`、`reportFileMaxBytes=524288`、`activityLimit=500`。
- **存储**：`stateFile` 默认为 `$DSH_HOME/storages/dsh-plugin-dispatch/state.json`；`legacyStateFile` 默认为同目录 `tasks.json`；`spacesDir` 默认为同目录 `spaces/`。

## 数据与迁移

- 状态以 v6 JSON 保存在本机 dsh 数据目录，保存事项、任务、记忆、提醒、动态、待投递队列与模型设置；每个事项的 `context.md` 为真实 Markdown 文件。
- 启动时自动兼容迁移 v2–v5 状态与旧版薄版 `tasks.json`（旧状态字段升级保留，旧 `tasks.json` 不修改、不删除）。
- 工作台写入通过带认证的 `POST /api/dsh-plugin-dispatch/actions` 完成，未认证请求返回 401；模型凭据与模型请求由 dsh 宿主及其模型目录管理，插件本身不管理模型凭据。

## 仓库结构

- `lib/index.js`：dsh 宿主插件、调度服务、状态机、持久化、迁移、HTTP API 与写操作。
- `lib/client.js`：原生 dsh 组件实现的工作台、右侧标签体验、模型设置与工作台交互。
- `lib/coordinator.js`：主控提示词与调度工具；`lib/checks.js`：机器检查；`lib/review.js`：只读复核提示词与结果解析；`lib/context.js`：`context.md` 章节工具。
- `cordis.patch.yml`：服务行与 `coordinator` / `reviewer` 预设的 bundle patch。

## 已知限制

- 仅支持 dsh `0.3.0-rc.3` 系列（`<0.4.0`）与 Node.js 22.19+/24+；主要面向官方 MiniMax Code 桌面端环境，其他 dsh 版本或部署方式需自行验证。
- 未发布到 npm，不提供独立 CLI、容器镜像或云端托管服务。
- 每套 dsh 状态只有一个全局 Bunny 主对话与一个内置主控预设，不能并行创建第二个主控。
- 默认任务模型依赖 dsh 宿主模型目录中可用的 `deepseek-official/deepseek-flash` 及对应凭据；其他 provider/model 需宿主已配置并在目录中可用。
- 状态、报告和交付物保存在本机，不做跨机同步或多人协同；Web 写操作依赖 dsh 的登录认证。
- 机器检查每任务最多 50 项，单文件检查读取上限 32MB；任务报告读取上限 512KB（超出截断）。
- 只读复核会话不能修改文件或运行命令；报告与交付物校验只检查文件存在与内容读取，不负责生成或修复文件。
- 插件界面文案提供中文与英文；其他宿主界面语言可能回退到默认文本。

## 许可证

MIT，见 `LICENSE`。图标来自 [Phosphor Icons](https://phosphoricons.com)（MIT）。
