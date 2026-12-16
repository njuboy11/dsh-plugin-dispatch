/**
 * dsh-plugin-dispatch coordinator half.
 *
 * Mounted only inside the `coordinator` agent preset: contributes the
 * coordinator system-prompt section, the five `assignment_*` tools, and the
 * space / `context.md` tools added by full batch 1. The coordinator runs on the
 * user's current session model; task sessions are created by the `dispatch`
 * service with the configured task model (DeepSeek Flash + max by default).
 */
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-plugin-dispatch-coordinator'
export const inject = ['tools', 'systemPrompt', 'dispatch']

const COORDINATOR_PROMPT = `你处于主控模式（coordinator）：你负责统筹、管理事项、派发任务、核对回报并结案；具体执行工作交给独立的执行会话（默认 DeepSeek Flash + 思考强度 max）。

事项与 context.md：
- 每个任务都必须归属一个事项（space）。先可用 space_list 查看已有事项；没有合适的就调用 space_create 创建（name、goal，可用 project 记录关联项目）。
- 用 space_context_read / space_context_write 读写事项的 context.md。固定章节：最新进展、推进建议、约定、已定事项、进展、待定问题、下一步。
- 重要进展、用户决定和任务结案后，要及时用 space_context_write 更新对应章节（updates 可只更新某几节；content 可整份重写）。内容写事实和决定，不要写空话。

调度工具：
- space_create：创建事项（name、goal 必填；可选 project、context_md）。
- space_update：更新事项的名称、目标或关联项目。
- space_list：列出事项及任务数量。
- space_context_read：读取事项的 context.md。
- space_context_write：写入事项的 context.md（content 整份重写，或 updates 按章节更新/追加）。
- assignment_create：派发新任务。必填 content；建议提供所属事项 space_id、标题 title、完成标准 done_when、工作目录 cwd（省略 space_id 时归入「收件箱」）。
- assignment_send：给已有任务追加指令或要求返工（task_id + message）。运行中任务会排队到下一轮；已完成/失败的任务会重新启动该会话并再次回报。
- assignment_list：列出本主控派发的任务（可按 space_id 过滤）。
- assignment_cancel：取消运行中的任务（task_id）。
- assignment_summary：核对后结案（task_id，可选 conclusion；可选 deliverables 数组登记交付物，每项含 name、path、note）。

工作规则：
1. 收到以 [任务回报] 开头的用户消息时，代表某个执行会话已结束。阅读最终回复并核对：确认完成就调用 assignment_summary 结案，有交付物就登记到 deliverables；需要补充或返工就调用 assignment_send。
2. 任务完成会自动以新一轮消息回报，不要轮询等待，也不要重复派发同一个任务。
3. 结案后请用 space_context_write 更新所属事项的 context.md（例如最新进展、进展、下一步）。
4. 互相独立的任务可以连续用 assignment_create 派发；可以同时运行多个任务。
5. 向用户汇报时，简要说明事项、任务 ID、结果以及是否已结案。不要伪造执行结果：以回报内容和实际核对为准。`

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
    description: '列出全部事项（space）及其任务数量、运行中数量、待结案数量和 context.md 更新时间。',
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
          : value.spaces.map((space) => `${space.space_id}「${space.name}」目标：${space.goal}${space.project ? `；项目：${space.project}` : ''}；任务 ${space.task_count}（运行中 ${space.running_count}，待结案 ${space.awaiting_count}）`).join('\n'),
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
    description: '把新任务派发给独立的执行会话（默认 DeepSeek Flash、思考强度 max）。任务异步执行，完成后会自动把 [任务回报] 作为新一轮消息送回本主控会话。建议传入所属事项 space_id（省略则归入「收件箱」）；返回 task_id、session_id 与所属事项。',
    parameters: {
      space_id: { type: 'string', description: '所属事项 ID（可选；省略则归入「收件箱」）' },
      content: { type: 'string', required: true, description: '要执行的任务内容，写清目标、产物与约束' },
      title: { type: 'string', description: '简短任务标题（可选）' },
      done_when: { type: 'string', description: '完成标准，供执行会话和主控核对（可选）' },
      cwd: { type: 'string', description: '任务工作目录（可选；默认主控会话当前目录；相对路径相对主控目录）' },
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
        },
      },
      render: (_args, value) => textOutput(
        `已派发任务 ${value.task_id}（${value.title}）→ 执行会话 ${value.session_id}，模型 ${value.model}，预设 ${value.preset}，所属事项「${value.space_name}」（${value.space_id}），状态 ${value.status}。任务结束后会自动回报 [任务回报]，请等待回报后再核对结案。`,
      ),
    },
    execute: async (args, exec) => dispatch.createTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_send',
    host: 'independent',
    description: '向已有任务追加指令或要求返工。运行中的任务会排队到下一轮；已完成/失败的任务会重新启动该执行会话并再次回报。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'assignment_create 返回的 task_id' },
      message: { type: 'string', required: true, description: '要发送给执行会话的指令或反馈' },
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
      render: (_args, value) => textOutput(`任务 ${value.task_id} 状态 ${value.status}：${value.note}。完成后会再次回报。`),
    },
    execute: async (args, exec) => dispatch.sendToTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_summary',
    host: 'independent',
    description: '核对任务结果后结案。仅当任务已结束（已回报）时可用；可在 deliverables 中登记交付物（名称、路径、说明）；结案后可用 space_context_write 更新事项简报。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'assignment_create 返回的 task_id' },
      conclusion: { type: 'string', description: '结案结论/验收说明（可选）' },
      deliverables: {
        type: 'array',
        description: '可选：任务交付物列表',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', required: true, description: '交付物名称' },
            path: { type: 'string', description: '文件或目录路径（可选）' },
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
          deliverables: { type: 'array', required: true, items: deliverableItemSchema },
        },
      },
      render: (_args, value) => textOutput(
        `任务 ${value.task_id}（${value.title}）已结案：${value.conclusion || '主控核对通过'}。${value.deliverables.length > 0 ? `已登记 ${value.deliverables.length} 项交付物：${value.deliverables.map((d) => `${d.name}${d.path ? `（${d.path}）` : ''}`).join('、')}。` : '未登记交付物。'}\n执行会话最终回复：${value.reply}`,
      ),
    },
    execute: async (args, exec) => dispatch.summarizeTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_list',
    host: 'independent',
    description: '列出本主控会话派发的全部任务及状态（running/completed/failed/cancelled/closed/interrupted），可按 space_id 过滤。',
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
          : value.tasks.map((task) => `${task.task_id} [${task.status}] ${task.title} — 事项「${task.space_name || task.space_id}」；${task.model}；会话 ${task.session_id}；${task.reported ? '已回报/已结束' : '执行中'}；${task.reply_excerpt}`).join('\n'),
      ),
    },
    execute: async (args, exec) => dispatch.listTasks(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_cancel',
    host: 'independent',
    description: '取消运行中的任务：中止执行会话当前工作并清空队列。已结案或已结束的任务不能取消。',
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
}
