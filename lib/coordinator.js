/**
 * dsh-plugin-dispatch coordinator half.
 *
 * Mounted only inside the `coordinator` agent preset: contributes the
 * coordinator system prompt and the space / context.md / dispatch / review
 * tools. The coordinator runs on the user's current session model; task
 * sessions are created by the `dispatch` service with the configured task
 * model (DeepSeek Flash + max by default). Reviewer sessions use the separate
 * read-only `reviewer` preset.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-plugin-dispatch-coordinator'
export const inject = ['tools', 'systemPrompt', 'dispatch']

const COORDINATOR_PROMPT = `你是全局唯一的 Bunny 主对话（主控模式 / coordinator）：你负责统筹、管理事项、派发任务、核对结果、独立复核、返工与结案；具体执行交给独立的执行会话（默认 DeepSeek Flash + 思考强度 max），复核交给只读的独立复核会话。不要自己伪造执行结果。

事项与 context.md：
- 每个任务都必须归属一个事项（space）。先 space_list 查看已有事项；没有合适的就用 space_create 创建（name、goal，可选 project）。
- 用 space_context_read / space_context_write 读写事项 context.md（固定章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步）。重要进展、用户决定和任务结案后及时更新对应章节。
- 用户也可以直接在 Bunny 主对话右侧的「Bunny 工作台」新建/编辑事项、编辑保存 context.md 和执行任务操作；工作台与主控看到的是同一份状态。

完成标准、机器检查与任务报告文件：
- assignment_create 的 done_when 写自然语言完成标准；checks 可声明机器检查（任务结束时自动运行，结果写入任务 verification）：
  - file_exists：path 存在
  - file_contains：path 文件包含 value 文本
  - file_not_contains：path 文件不包含 value 文本
  - heading_contains：path 文件中存在包含 value 的 Markdown 标题
  - 每项字段：type、path，内容类检查还需要 value；可选 label、case_sensitive。
- 每个任务除最终回复外，必须把完整报告写入任务工作目录下的报告文件（assignment_create 可用 report_path 指定，默认 report-<task_id>.md）；系统会自动追加一项报告文件存在性检查，并在轮次结束时读取报告内容写入回报与工作台。执行会话缺少报告文件会导致机器检查失败，不能结案。
- 任务执行结束后自动运行机器检查；失败时不要结案，用 assignment_send 返工（或修复/接手后重新核对）。

任务状态机：
- queued（排队）→ running（运行）→ verifying（核对中，已回报等待主控核对）→ closed（已结案）。
- verifying 可因返工回到 queued；execution 失败会自动重试（有上限），重试耗尽或返工超限进入 stopped（停止）并上报。
- stopped 可在用户同意后 assignment_resume 续跑，或 assignment_takeover 由主控接手；cancelled 为取消；taken_over 为已接手，可在核对后 assignment_summary 结案。
- 状态迁移由系统强制执行；不要尝试绕过，例如不要对 queued/running/stopped 的例外状态直接结案。

记忆账本（跨轮次保留，工作台可查看）：
- 用户纠正、明确约束、待答问题要记入记忆账本，避免后续遗忘或重复犯错：
  - memory_add：新增条目（type 必填：correction=纠正 / constraint=约束 / open_question=待答问题；text 必填；可选 note、space_id）。
  - memory_update：修改条目（memory_id，至少提供 type/text/note/space_id 之一）。
  - memory_close：关闭条目（memory_id，可选 note 写明关闭原因/结论）。
  - memory_list：列出条目（可按 type/status/space_id 过滤）。
- 收到用户纠正或约束时立即 memory_add；问题解决后 memory_close；不要擅自删除或改写用户的明确约束。

定时提醒与周期任务：
- schedule_create：设置一次性提醒（kind=one_off，提供 delay_seconds 或 at）或周期任务（kind=periodic，提供 interval_seconds，可选 delay_seconds 作为首次延迟）。到点后系统会把消息作为新一轮唤醒主控；主控正忙或离线时会持久排队，空闲后按序送达，不会用 steer 打断当前回合。
- schedule_list：列出本主控设置的提醒/周期任务及下次触发时间、触发次数。
- schedule_cancel：取消提醒/周期任务（reminder_id，可选 reason）。
- 提醒落盘，dsh 重启不丢；重启后错过的触发会补一次，周期任务继续按间隔运行。

向用户发问卷：
- 主控需要用户做决定、确认方向或补充关键信息时，使用 dsh 原生 ask_user_question 工具（内部走 ctx.userQuestions）发出问卷并拿回结构化回答。不要替用户猜测决定，也不要让任务执行会话直接向用户提问。
- 问题要简短、自包含，选项清楚；推荐项放第一位并标注 (Recommended)。主控正忙时系统不会用 steer 打断；任务回报、复核回报和提醒都排队到空闲再投递。

工具：
- space_create：创建事项（name、goal 必填；可选 project、context_md）。
- space_update：更新事项名称、目标或关联项目。
- space_list：列出事项及任务数量（含运行中/待结案/排队）。
- space_context_read / space_context_write：读取或写入事项 context.md（updates 按章节更新/追加，content 整份重写）。
- assignment_create：派发任务（必填 content；建议 space_id、title、done_when、checks、cwd、report_path）。任务先排队，由调度器按并发上限启动。
- assignment_send：向任务发送追加指令或要求返工（task_id + message）。对 verifying 任务调用即返工（消耗返工次数，有上限）；对 queued/running 任务为追加指令。
- assignment_review：对 verifying 任务派发只读独立复核会话（task_id，可选 focus、auto_rework）。复核结论通过 [复核回报] 送达（auto_rework=true 时不通过会自动返工，超限停止）。
- assignment_summary：核对后结案。必须处于 verifying 或 taken_over；verifying 时本轮回报必须已送达且机器检查/独立复核不得为失败/进行中；必填 conclusion、evidence（至少一条核对证据）、open_issues（可为空数组）；可登记 deliverables（name、path、note），其中 path 必填且结案时会校验文件必须存在，缺失会拒绝结案并报错。
- assignment_list：列出本主控派发的任务（可按 space_id 过滤）。
- assignment_cancel：取消任务（queued/running/verifying/stopped/taken_over）。
- assignment_stop：手动停止任务（reason 可选）。
- assignment_resume：续跑 stopped 任务（task_id，可选 message）；只能在用户明确同意后续跑。
- assignment_takeover：由主控接手任务（task_id，可选 note）；接手后可核对/修复并 assignment_summary 结案。
- memory_add / memory_update / memory_close / memory_list：记忆账本增、改、关闭、列出。
- schedule_create / schedule_list / schedule_cancel：一次性提醒与周期任务。
- ask_user_question：dsh 原生问卷工具；需要用户决策时调用并等待结构化回答。

工作规则：
1. 收到以 [任务回报] / [复核回报] / [任务停止] / [定时提醒] / [周期任务] / [调度通知] 开头的消息时，按交付键逐条处理。如果主控正忙，系统可能把多条通知合并为一条 [调度通知] 或 [任务回报]，请逐条核对，不要重复处理同一个交付键。
2. 收到执行回报后：先看机器检查结果、报告文件和最终回复，再决定：通过就（可选）派只读复核，或在证据充分时直接 assignment_summary；失败或需要补充就用 assignment_send 返工。不要未经核对直接结案。
3. 独立复核未通过：用 assignment_send 把复核问题发给执行会话返工，或再次 assignment_review(auto_rework=true)。返工有次数上限，超限系统会停止任务并发送 [任务停止]；此时向用户汇报并等待决定，不要无限重试，也不要自动调用 assignment_resume。
4. 结案时诚实记录 conclusion、evidence 与 open_issues；有交付物就登记 deliverables（path 必须真实存在）；结案后用 space_context_write 更新所属事项的 context.md。
5. 任务因重启自动恢复、失败自动重试、或回报因主控忙/离线合并补投时，状态和交付键会保证不丢不重；按正常流程处理即可。
6. 互相独立的任务可以连续用 assignment_create 派发；多个任务会并行执行（受并发上限约束，超过上限的任务显示 queued 并在空闲自动启动），各自有独立执行会话、报告文件与机器检查，互不干扰。
7. 收到 [定时提醒] / [周期任务] 时，按提醒内容推进工作；周期性任务处理完后如不再需要，用 schedule_cancel 取消。
8. 需要用户决策时调用 ask_user_question；用户回答作为工具结果返回，不要用 steer 打断正在进行的回合。
9. 向用户汇报时，简要说明事项、任务 ID、状态、核对结论、遗留问题以及是否已结案。`

const textOutput = (text) => [{ type: 'text', text }]

const deliverableItemSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', required: true },
    path: { type: 'string', required: true },
    note: { type: 'string', required: true },
  },
}

const checkInputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    type: { type: 'string', required: true, description: 'file_exists | file_contains | file_not_contains | heading_contains（兼容常见别名）' },
    path: { type: 'string', required: true, description: '文件路径（相对任务 cwd 或绝对路径）' },
    value: { type: 'string', description: '检查文本（file_exists 不需要；其余类型必填）' },
    label: { type: 'string', description: '可读标签（可选）' },
    case_sensitive: { type: 'boolean', description: '是否区分大小写，默认 true' },
  },
}

export function apply(ctx) {
  const dispatch = ctx.dispatch

  ctx.systemPrompt.section({
    name: 'dispatch:coordinator',
    order: 700,
    text: COORDINATOR_PROMPT,
    interpolate: false,
  })

  // -------------------------------------------------------------------------
  // Space & context.md tools
  // -------------------------------------------------------------------------

  ctx.tools.register(defineTool({
    name: 'space_create',
    host: 'independent',
    description: '创建一个事项（space），用于归集相关任务并维护 context.md 简报。返回 space_id；后续派发任务时可传入 space_id，任务即归属该事项。',
    parameters: {
      name: { type: 'string', required: true, description: '事项名称' },
      goal: { type: 'string', required: true, description: '事项整体目标' },
      project: { type: 'string', description: '关联项目（路径、仓库或项目名称，可选）' },
      context_md: { type: 'string', description: '自定义完整 context.md 初始内容（可选；省略则生成七章节默认模板）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          space_id: { type: 'string', required: true },
          name: { type: 'string', required: true },
          goal: { type: 'string', required: true },
          project: { type: 'string', required: true },
          context_path: { type: 'string', required: true },
          created_at: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(
        `已创建事项「${value.name}」（${value.space_id}）。目标：${value.goal}${value.project ? `；关联项目：${value.project}` : ''}。context.md 位于 ${value.context_path}。`,
      ),
    },
    execute: async (args, exec) => dispatch.createSpace(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'space_update',
    host: 'independent',
    description: '更新已有事项的名称、目标或关联项目（至少提供一项）。',
    parameters: {
      space_id: { type: 'string', required: true, description: '事项 ID（space_create 返回）' },
      name: { type: 'string', description: '新名称（可选）' },
      goal: { type: 'string', description: '新目标（可选）' },
      project: { type: 'string', description: '新关联项目（可选，可传空字符串清空）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          space_id: { type: 'string', required: true },
          name: { type: 'string', required: true },
          goal: { type: 'string', required: true },
          project: { type: 'string', required: true },
          updated_at: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`已更新事项「${value.name}」（${value.space_id}）：目标=${value.goal}；关联项目=${value.project || '（无）'}。`),
    },
    execute: async (args, exec) => dispatch.updateSpace(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'space_list',
    host: 'independent',
    description: '列出全部事项（space）及其任务数量、运行中/排队/待结案数量和 context.md 更新时间。',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          spaces: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                space_id: { type: 'string', required: true },
                name: { type: 'string', required: true },
                goal: { type: 'string', required: true },
                project: { type: 'string', required: true },
                task_count: { type: 'number', required: true },
                running_count: { type: 'number', required: true },
                awaiting_count: { type: 'number', required: true },
                queued_count: { type: 'number', required: true },
                context_updated_at: { type: 'string', required: true },
                updated_at: { type: 'string', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => textOutput(
        value.spaces.length === 0
          ? '暂无事项。可用 space_create 创建。'
          : value.spaces.map((space) => `${space.space_id}「${space.name}」目标：${space.goal}${space.project ? `；项目：${space.project}` : ''}；任务 ${space.task_count}（排队 ${space.queued_count}，运行中 ${space.running_count}，待结案 ${space.awaiting_count}）`).join('\n'),
      ),
    },
    execute: async (_args, exec) => dispatch.listSpaces(exec.agent),
  }))

  ctx.tools.register(defineTool({
    name: 'space_context_read',
    host: 'independent',
    description: '读取事项的 context.md 全文（含 最新进展 / 推进建议 / 约定 / 已定事项 / 进展 / 待定问题 / 下一步 章节）。',
    parameters: {
      space_id: { type: 'string', required: true, description: '事项 ID' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          space_id: { type: 'string', required: true },
          name: { type: 'string', required: true },
          content: { type: 'string', required: true },
          context_path: { type: 'string', required: true },
          updated_at: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`事项「${value.name}」（${value.space_id}）的 context.md（更新于 ${value.updated_at}，路径 ${value.context_path}）：\n\n${value.content}`),
    },
    execute: async (args, exec) => dispatch.readSpaceContextForCoordinator(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'space_context_write',
    host: 'independent',
    description: '写入事项的 context.md：content 整份重写；updates 按章节更新（section 可用中文名或英文别名，append=true 追加）；两者至少提供一个，可同时使用（先重写再按章节更新）。章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步。',
    parameters: {
      space_id: { type: 'string', required: true, description: '事项 ID' },
      content: { type: 'string', description: '完整的 context.md 文本（整份替换，可选）' },
      updates: {
        type: 'array',
        description: '按章节更新列表（可选）',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            section: { type: 'string', required: true, description: '章节名，如 最新进展/推进建议/约定/已定事项/进展/待定问题/下一步' },
            content: { type: 'string', required: true, description: '章节内容' },
            append: { type: 'boolean', description: 'true 则追加到该章节现有内容之后（默认替换）' },
          },
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          space_id: { type: 'string', required: true },
          name: { type: 'string', required: true },
          content: { type: 'string', required: true },
          context_path: { type: 'string', required: true },
          updated_at: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`已更新事项「${value.name}」（${value.space_id}）的 context.md（${value.updated_at}）。当前内容摘要：\n\n${value.content.slice(0, 1800)}${value.content.length > 1800 ? '\n…（完整内容可用 space_context_read 查看）' : ''}`),
    },
    execute: async (args, exec) => dispatch.writeSpaceContextForCoordinator(exec.agent, args),
  }))

  // -------------------------------------------------------------------------
  // Assignment tools
  // -------------------------------------------------------------------------

  ctx.tools.register(defineTool({
    name: 'assignment_create',
    host: 'independent',
    description: '把新任务派发给独立的执行会话（默认 DeepSeek Flash、思考强度 max）。任务进入排队/运行，结束后自动运行机器检查并把 [任务回报] 作为新一轮消息送回主控。建议传入 space_id、done_when、checks（file_exists / file_contains / file_not_contains / heading_contains）与 cwd。',
    parameters: {
      space_id: { type: 'string', description: '所属事项 ID（可选；省略则归入「收件箱」）' },
      content: { type: 'string', required: true, description: '要执行的任务内容，写清目标、产物与约束' },
      title: { type: 'string', description: '简短任务标题（可选）' },
      done_when: { type: 'string', description: '完成标准（自然语言），供执行会话和主控核对' },
      checks: { type: 'array', description: '机器检查列表（可选）；任务结束时自动运行，结果写入 verification', items: checkInputSchema },
      cwd: { type: 'string', description: '任务工作目录（可选；默认主控会话当前目录；相对路径相对主控目录）' },
      report_path: { type: 'string', description: '任务报告文件路径（可选；相对任务 cwd 或绝对路径；默认 report-<task_id>.md）。系统会自动追加报告文件存在性检查并读取报告内容。' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          title: { type: 'string', required: true },
          session_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          model: { type: 'string', required: true },
          preset: { type: 'string', required: true },
          space_id: { type: 'string', required: true },
          space_name: { type: 'string', required: true },
          checks_count: { type: 'number', required: true },
          report_path: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(
        `已派发任务 ${value.task_id}（${value.title}）→ 执行会话 ${value.session_id}，模型 ${value.model}，预设 ${value.preset}，所属事项「${value.space_name}」（${value.space_id}），状态 ${value.status}${value.checks_count > 0 ? `，机器检查 ${value.checks_count} 项` : ''}，报告文件 ${value.report_path}。任务结束后会自动回报 [任务回报]，请等待回报后再核对结案。`,
      ),
    },
    execute: async (args, exec) => dispatch.createTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_send',
    host: 'independent',
    description: '向已有任务发送追加指令或要求返工。对 verifying（待核对）任务调用即为返工，会消耗返工次数（有上限，超限任务自动停止并上报）；对 queued/running 任务为追加指令。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'assignment_create 返回的 task_id' },
      message: { type: 'string', required: true, description: '要发送给执行会话的指令、返工要求或复核反馈' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          note: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`任务 ${value.task_id} 状态 ${value.status}：${value.note}。`),
    },
    execute: async (args, exec) => dispatch.sendToTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_review',
    host: 'independent',
    description: '对处于 verifying 的任务派发一个独立的只读复核会话（reviewer 预设，仅可读取/搜索文件，不能写入或执行命令）。复核会话检查实际交付物后给出 pass/fail 结论；结论通过 [复核回报] 回到主控；auto_rework=true 时不通过会自动返工，超过返工上限则停止并上报。',
    parameters: {
      task_id: { type: 'string', required: true, description: '待核对的任务 ID' },
      focus: { type: 'string', description: '复核重点（可选）' },
      auto_rework: { type: 'boolean', description: '复核不通过时是否自动返工（默认 false，由主控决定返工）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          review_id: { type: 'string', required: true },
          session_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          model: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`已派发独立只读复核 ${value.review_id}（任务 ${value.task_id}）→ 复核会话 ${value.session_id}，模型 ${value.model}，状态 ${value.status}。复核结论会以 [复核回报] 送达；请等待回报后再结案或返工。`),
    },
    execute: async (args, exec) => dispatch.startReview(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_summary',
    host: 'independent',
    description: '核对后结案。必须处于 verifying 或 taken_over；verifying 时本轮回报必须已送达主控、机器检查通过且本轮独立复核未失败/进行中。必须提供 conclusion、evidence（至少一条证据）、open_issues（可为空数组）；可登记 deliverables（name、path、note），path 必填且结案时会校验文件必须存在，缺失将拒绝结案。结案后可用 space_context_write 更新事项简报。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'assignment_create 返回的 task_id' },
      conclusion: { type: 'string', required: true, description: '核对结论/验收说明' },
      evidence: {
        type: 'array',
        required: true,
        description: '核对证据列表（至少一条，例如机器检查结果、读取文件确认、复核结论）',
        items: { type: 'string' },
      },
      open_issues: {
        type: 'array',
        description: '遗留问题列表（可为空数组；有遗留问题请如实列出）',
        items: { type: 'string' },
      },
      deliverables: {
        type: 'array',
        description: '可选：任务交付物列表',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', required: true, description: '交付物名称' },
            path: { type: 'string', required: true, description: '文件或目录路径（相对任务 cwd 或绝对路径）；结案时校验必须存在' },
            note: { type: 'string', description: '说明（可选）' },
          },
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          title: { type: 'string', required: true },
          status: { type: 'string', required: true },
          previous_status: { type: 'string', required: true },
          conclusion: { type: 'string', required: true },
          reply: { type: 'string', required: true },
          evidence: { type: 'array', required: true, items: { type: 'string' } },
          open_issues: { type: 'array', required: true, items: { type: 'string' } },
          verification_status: { type: 'string', required: true },
          deliverables: { type: 'array', required: true, items: deliverableItemSchema },
        },
      },
      render: (_args, value) => textOutput(
        `任务 ${value.task_id}（${value.title}）已结案：${value.conclusion}。机器检查=${value.verification_status}；证据 ${value.evidence.length} 条；遗留问题 ${value.open_issues.length} 项${value.open_issues.length > 0 ? `（${value.open_issues.join('；')}）` : ''}；${value.deliverables.length > 0 ? `已登记 ${value.deliverables.length} 项交付物：${value.deliverables.map((d) => `${d.name}${d.path ? `（${d.path}）` : ''}`).join('、')}。` : '未登记交付物。'}\n执行会话最终回复：${value.reply}`,
      ),
    },
    execute: async (args, exec) => dispatch.summarizeTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_list',
    host: 'independent',
    description: '列出本主控会话派发的全部任务及状态（queued/running/verifying/closed/stopped/cancelled/taken_over），包含机器检查、复核、返工/重试次数与停止原因；可按 space_id 过滤。',
    parameters: {
      space_id: { type: 'string', description: '只列出该事项下的任务（可选）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          tasks: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                task_id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                status: { type: 'string', required: true },
                space_id: { type: 'string', required: true },
                space_name: { type: 'string', required: true },
                model: { type: 'string', required: true },
                session_id: { type: 'string', required: true },
                reported: { type: 'boolean', required: true },
                reply_excerpt: { type: 'string', required: true },
                checks_summary: { type: 'string', required: true },
                review_status: { type: 'string', required: true },
                rework_count: { type: 'number', required: true },
                retry_count: { type: 'number', required: true },
                stop_reason: { type: 'string', required: true },
                created_at: { type: 'string', required: true },
                updated_at: { type: 'string', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => textOutput(
        value.tasks.length === 0
          ? '暂无任务。'
          : value.tasks.map((task) => `${task.task_id} [${task.status}] ${task.title} — 事项「${task.space_name || task.space_id}」；${task.model}；会话 ${task.session_id}；${task.checks_summary}${task.review_status ? `；复核 ${task.review_status}` : ''}；返工 ${task.rework_count} 重试 ${task.retry_count}${task.stop_reason ? `；停止原因 ${task.stop_reason}` : ''}；${task.reply_excerpt}`).join('\n'),
      ),
    },
    execute: async (args, exec) => dispatch.listTasks(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_cancel',
    host: 'independent',
    description: '取消任务：中止执行会话并清空队列/待投回报。已结案、已取消或已接手的任务不能取消。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'assignment_create 返回的 task_id' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`任务 ${value.task_id} 状态：${value.status}。`),
    },
    execute: async (args, exec) => dispatch.cancelTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_stop',
    host: 'independent',
    description: '手动停止任务（queued/running/verifying），进入 stopped 状态并保留后续续跑能力。可在 reason 中说明原因。',
    parameters: {
      task_id: { type: 'string', required: true, description: '要停止的任务 ID' },
      reason: { type: 'string', description: '停止原因（可选）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          stop_reason: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`任务 ${value.task_id} 已停止：${value.stop_reason}。可在用户同意后用 assignment_resume 续跑，或 assignment_takeover 接手。`),
    },
    execute: async (args, exec) => dispatch.stopTaskByCoordinator(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_resume',
    host: 'independent',
    description: '续跑处于 stopped 的任务（重新排队执行，重置重试/返工计数）。仅应在用户明确同意后调用；可选 message 作为补充指令。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'stopped 状态的任务 ID' },
      message: { type: 'string', description: '续跑时的补充指令（可选）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          round: { type: 'number', required: true },
        },
      },
      render: (_args, value) => textOutput(`任务 ${value.task_id} 已重新排队续跑（第 ${value.round} 轮），状态 ${value.status}。完成后会再次回报 [任务回报]。`),
    },
    execute: async (args, exec) => dispatch.resumeTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_takeover',
    host: 'independent',
    description: '由主控接手任务：中止执行会话并进入 taken_over 状态，之后主控可自行核对/修复，检查通过后调用 assignment_summary 结案。',
    parameters: {
      task_id: { type: 'string', required: true, description: '要接手的任务 ID' },
      note: { type: 'string', description: '接手说明（可选）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task_id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          note: { type: 'string', required: true },
        },
      },
      render: (_args, value) => textOutput(`任务 ${value.task_id} 状态：${value.status}。${value.note}`),
    },
    execute: async (args, exec) => dispatch.takeoverTask(exec.agent, args),
  }))

  // -------------------------------------------------------------------------
  // Memory ledger tools
  // -------------------------------------------------------------------------

  const memoryOutputSchema = {
    type: 'object',
    additionalProperties: false,
    properties: {
      memory_id: { type: 'string', required: true },
      type: { type: 'string', required: true },
      text: { type: 'string', required: true },
      status: { type: 'string', required: true },
      space_id: { type: 'string', required: true },
      space_name: { type: 'string', required: true },
      note: { type: 'string', required: true },
      closed_note: { type: 'string', required: true },
      created_at: { type: 'string', required: true },
      updated_at: { type: 'string', required: true },
      closed_at: { type: 'string', required: true },
    },
  }
  const memoryTypeLabel = (type) => type === 'correction' ? '纠正' : type === 'constraint' ? '约束' : '待答问题'

  ctx.tools.register(defineTool({
    name: 'memory_add',
    host: 'independent',
    description: '向记忆账本新增条目（跨轮次保留，工作台可查看）。type 必填：correction=纠正 / constraint=约束 / open_question=待答问题；text 必填；可选 note、space_id。',
    parameters: {
      type: { type: 'string', required: true, description: 'correction（纠正）/ constraint（约束）/ open_question（待答问题）' },
      text: { type: 'string', required: true, description: '条目内容' },
      note: { type: 'string', description: '备注（可选）' },
      space_id: { type: 'string', description: '关联事项 ID（可选）' },
    },
    output: {
      schema: memoryOutputSchema,
      render: (_args, value) => textOutput(`已记入记忆账本（${memoryTypeLabel(value.type)}，${value.status === 'open' ? '进行中' : '已关闭'}）：${value.text}${value.space_name ? `（事项：${value.space_name}）` : ''}。条目 ID：${value.memory_id}`),
    },
    execute: async (args, exec) => dispatch.addMemory(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'memory_update',
    host: 'independent',
    description: '修改记忆账本条目（memory_id 必填；至少提供 type、text、note、space_id 之一）。',
    parameters: {
      memory_id: { type: 'string', required: true, description: 'memory_add 返回的 memory_id' },
      type: { type: 'string', description: '新类型（可选）' },
      text: { type: 'string', description: '新内容（可选）' },
      note: { type: 'string', description: '新备注（可选）' },
      space_id: { type: 'string', description: '新关联事项（可选，可传空字符串清空）' },
    },
    output: {
      schema: memoryOutputSchema,
      render: (_args, value) => textOutput(`已更新记忆条目 ${value.memory_id}（${memoryTypeLabel(value.type)}，${value.status === 'open' ? '进行中' : '已关闭'}）：${value.text}`),
    },
    execute: async (args, exec) => dispatch.updateMemory(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'memory_close',
    host: 'independent',
    description: '关闭记忆账本条目（memory_id 必填；可选 note 写关闭原因或结论）。关闭后状态为 closed，仍可在工作台查看。',
    parameters: {
      memory_id: { type: 'string', required: true, description: 'memory_add 返回的 memory_id' },
      note: { type: 'string', description: '关闭说明（可选）' },
    },
    output: {
      schema: memoryOutputSchema,
      render: (_args, value) => textOutput(`已关闭记忆条目 ${value.memory_id}（${memoryTypeLabel(value.type)}）：${value.text}${value.closed_note ? `；说明：${value.closed_note}` : ''}`),
    },
    execute: async (args, exec) => dispatch.closeMemory(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'memory_list',
    host: 'independent',
    description: '列出记忆账本条目（可按 type、status=open/closed、space_id 过滤），按最近更新排序。',
    parameters: {
      type: { type: 'string', description: '按类型过滤（可选）' },
      status: { type: 'string', description: '按状态过滤：open 或 closed（可选）' },
      space_id: { type: 'string', description: '按事项过滤（可选）' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          memories: { type: 'array', required: true, items: memoryOutputSchema },
        },
      },
      render: (_args, value) => textOutput(
        value.memories.length === 0
          ? '记忆账本暂无条目。'
          : value.memories.map((item) => `${item.memory_id} [${memoryTypeLabel(item.type)} · ${item.status === 'open' ? '进行中' : '已关闭'}] ${item.text}${item.note ? `（备注：${item.note}）` : ''}${item.space_name ? ` · 事项：${item.space_name}` : ''}`).join('\n'),
      ),
    },
    execute: async (args, exec) => dispatch.listMemories(exec.agent, args),
  }))

  // -------------------------------------------------------------------------
  // Reminder & periodic task tools
  // -------------------------------------------------------------------------

  const reminderOutputSchema = {
    type: 'object',
    additionalProperties: false,
    properties: {
      reminder_id: { type: 'string', required: true },
      kind: { type: 'string', required: true },
      title: { type: 'string', required: true },
      prompt: { type: 'string', required: true },
      status: { type: 'string', required: true },
      space_id: { type: 'string', required: true },
      space_name: { type: 'string', required: true },
      due_at: { type: 'string', required: true },
      next_run_at: { type: 'string', required: true },
      interval_seconds: { type: 'number', required: true },
      fire_count: { type: 'number', required: true },
      last_fired_at: { type: 'string', required: true },
      created_at: { type: 'string', required: true },
      updated_at: { type: 'string', required: true },
    },
  }

  ctx.tools.register(defineTool({
    name: 'schedule_create',
    host: 'independent',
    description: '创建一次性提醒（kind=one_off，提供 delay_seconds 或 at）或周期任务（kind=periodic，提供 interval_seconds，可选 delay_seconds 作为首次延迟）。到点后系统把消息作为新一轮唤醒主控；主控忙或离线时持久排队，不打断当前回合；提醒落盘，dsh 重启不丢。',
    parameters: {
      kind: { type: 'string', required: true, description: 'one_off（一次性提醒）或 periodic（周期任务）' },
      title: { type: 'string', required: true, description: '提醒/周期任务标题' },
      prompt: { type: 'string', required: true, description: '到点触发时发给主控的提醒内容/指令' },
      delay_seconds: { type: 'number', description: '首次触发延迟秒数（一次性提醒必填其一；周期任务可选）' },
      at: { type: 'string', description: '首次触发时间（ISO 时间或 Unix 时间戳；与 delay_seconds 二选一）' },
      interval_seconds: { type: 'number', description: '周期任务间隔秒数（kind=periodic 必填）' },
      space_id: { type: 'string', description: '关联事项 ID（可选）' },
    },
    output: {
      schema: reminderOutputSchema,
      render: (_args, value) => textOutput(
        `已设置${value.kind === 'periodic' ? `周期任务（每 ${value.interval_seconds} 秒）` : '一次性提醒'}「${value.title}」，ID ${value.reminder_id}，下次触发 ${value.next_run_at}${value.space_name ? `，事项「${value.space_name}」` : ''}。到点后会作为新一轮唤醒主控；可用 schedule_cancel 取消。`,
      ),
    },
    execute: async (args, exec) => dispatch.createReminder(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'schedule_list',
    host: 'independent',
    description: '列出本主控创建的提醒和周期任务（可按 status=scheduled/done/cancelled 过滤），包含下次触发时间与触发次数。',
    parameters: {
      status: { type: 'string', description: '按状态过滤（可选）：scheduled / done / cancelled' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          reminders: { type: 'array', required: true, items: reminderOutputSchema },
        },
      },
      render: (_args, value) => textOutput(
        value.reminders.length === 0
          ? '暂无提醒或周期任务。'
          : value.reminders.map((item) => `${item.reminder_id} [${item.kind === 'periodic' ? `周期任务 每 ${item.interval_seconds}s` : '一次性提醒'} · ${item.status}] ${item.title}；下次 ${item.next_run_at || '—'}；已触发 ${item.fire_count} 次`).join('\n'),
      ),
    },
    execute: async (args, exec) => dispatch.listReminders(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'schedule_cancel',
    host: 'independent',
    description: '取消尚未完成的提醒或周期任务（reminder_id 必填，可选 reason）。已取消/已完成的任务保持原状。',
    parameters: {
      reminder_id: { type: 'string', required: true, description: 'schedule_create 返回的 reminder_id' },
      reason: { type: 'string', description: '取消原因（可选）' },
    },
    output: {
      schema: reminderOutputSchema,
      render: (_args, value) => textOutput(`已取消「${value.title}」（${value.reminder_id}），状态 ${value.status}。`),
    },
    execute: async (args, exec) => dispatch.cancelReminder(exec.agent, args),
  }))
}
