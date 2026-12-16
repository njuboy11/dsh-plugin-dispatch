# dsh-plugin-dispatch

在 dsh（0.3.0-rc.3）上实现「高级模型主控 + 次等模型执行」的薄版调度插件：主控 preset 用用户当前会话的模型运行，通过五个 `assignment_*` 工具把任务派发给独立的执行会话（默认 `deepseek-official/deepseek-flash` + `reasoningEffort: max`，可配置）；任务结束后自动把 `[任务回报]` 作为新一轮消息送回主控会话（主控正忙时排队，不丢失、不重复投递），主控核对后用 `assignment_summary` 结案。

任务状态只保存在内存中，并落一份状态文件用于重启后把未完成任务标为 `interrupted`；不做恢复。不含事项/`context.md`、核对门禁、重启恢复、记忆等更重的机制。

## 组成

- `lib/index.js`：宿主插件。提供 `dispatch` 服务（任务控制器）：
  - 用 `ctx.agents.create` + `agentPresets.mount` 创建独立任务会话（预设默认 `standard`，模型默认 `deepseek-official/deepseek-flash` + `effort=max`）；
  - 监听/读取任务会话的 `turn/end` 与 `assistant/message`，用 `agent.followup()` 把 `[任务回报]` 投递给主控会话（主控正忙时 followup 会排到当前 turn 结束后的新 turn；主控不在线时进内存队列，`agent/created` 时补投；用 `taskId:round:reportIndex` 去重）；
  - 提供 `GET /api/dsh-plugin-dispatch/tasks?sessionId=<主控会话 ID>` 给前端轮询。
- `lib/coordinator.js`：只挂载在主控 preset 中的插件：精简中文主控提示词（约 20 行）+ 五个工具 `assignment_create / assignment_send / assignment_summary / assignment_list / assignment_cancel`。
- `lib/client.js`：浏览器端 lazy-CJS bundle（无需构建）。使用 dsh 原生 Session 面板活动机制（`sessionPanelActivities`，order 260，位于「共享任务」与「后台任务」之间）列出本会话的调度任务；每行可展开到原生 `conversation.session.panel.activity.item.content` slot，显示任务指令、每轮回报、结案结论，并提供「打开任务会话」按钮。样式只使用 `--dsw-*` 设计变量。
- `cordis.patch.yml`：dsh bundle patch，插入全局调度服务行与主控 preset（id `coordinator`，名称「主控模式」）。

## 安装

不发布 npm；源码仓库为私有仓库 `njuboy11/dsh-plugin-dispatch`。在 dsh 主机上任选其一：

```sh
# 1) 从本地目录/链接安装为 profile bundle
dsh plugin --profile <profile> add /path/to/dsh-plugin-dispatch

# 2) 从 GitHub 私有仓库安装（需要该机器有对应 GitHub 访问权限）
dsh plugin --profile <profile> add github:njuboy11/dsh-plugin-dispatch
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
| `stateFile` | `$DSH_HOME/storages/dsh-plugin-dispatch/tasks.json` | 状态文件路径 |

主控会话使用用户当前会话的模型；在 Web UI 新建会话时选择「主控模式」即可。主控派发任务后，任务会话会作为一个普通会话出现在 dsh 会话列表中（可打开查看）。

## 任务状态

`running` → `completed`（已回报待结案）或 `failed`；主控结案后为 `closed`；取消为 `cancelled`；dsh 重启时未完成任务标为 `interrupted`。`assignment_list` 与任务界面显示这些状态。
