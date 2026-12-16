/**
 * dsh-plugin-dispatch coordinator half.
 *
 * Mounted only inside the `coordinator` agent preset: contributes a short
 * coordinator system-prompt section and the five `assignment_*` tools. The
 * coordinator runs on the user's current session model; task sessions are
 * created by the `dispatch` service with the configured task model.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-plugin-dispatch-coordinator'
export const inject = ['tools', 'systemPrompt', 'dispatch']

const COORDINATOR_PROMPT = `你处于主控模式（coordinator）：你负责统筹、派发任务、核对回报并结案；具体执行工作交给独立的执行会话（默认 DeepSeek Flash + 思考强度 max）。

可用调度工具：
- assignment_create：派发新任务。必填 content（任务内容）；可选 title、done_when（完成标准）、cwd（工作目录，默认当前会话目录）。
- assignment_send：给已有任务追加指令或要求返工（task_id + message）。运行中的任务会排队到下一轮；已完成/失败的任务会重新启动该会话并再次回报。
- assignment_list：列出本主控派发的全部任务及状态。
- assignment_cancel：取消运行中的任务（task_id）。
- assignment_summary：核对后结案（task_id，可选 conclusion）。

工作规则：
1. 收到以 [任务回报] 开头的用户消息时，代表某个执行会话已结束。阅读其中的最终回复并核对；确认完成就调用 assignment_summary 结案；需要补充或返工就调用 assignment_send。
2. 任务完成会自动以新一轮消息回报，不要轮询等待，也不要重复派发同一个任务。
3. 互相独立的任务可以连续用 assignment_create 派发；可以同时运行多个任务。
4. 向用户汇报时，简要说明任务 ID、结果以及是否已结案。不要伪造执行结果：以回报内容和实际核对为准。`

const textOutput = (text) => [{ type: 'text', text }]

export function apply(ctx) {
  const dispatch = ctx.dispatch

  ctx.systemPrompt.section({
    name: 'dispatch:coordinator',
    order: 700,
    text: COORDINATOR_PROMPT,
    interpolate: false,
  })

  ctx.tools.register(defineTool({
    name: 'assignment_create',
    host: 'independent',
    description: '把新任务派发给独立的执行会话（默认 DeepSeek Flash、思考强度 max）。任务异步执行，完成后会自动把 [任务回报] 作为新一轮消息送回本主控会话。返回 task_id 与 session_id。',
    parameters: {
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
        },
      },
      render: (_args, value) => textOutput(
        `已派发任务 ${value.task_id}（${value.title}）→ 执行会话 ${value.session_id}，模型 ${value.model}，预设 ${value.preset}，状态 ${value.status}。任务结束后会自动回报 [任务回报]，请等待回报后再核对结案。`,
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
    description: '核对任务结果后结案。仅当任务已结束（已回报）时可用；结案后任务不再接受 assignment_send。',
    parameters: {
      task_id: { type: 'string', required: true, description: 'assignment_create 返回的 task_id' },
      conclusion: { type: 'string', description: '结案结论/验收说明（可选）' },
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
        },
      },
      render: (_args, value) => textOutput(`任务 ${value.task_id}（${value.title}）已结案：${value.conclusion || '主控核对通过'}。\n执行会话最终回复：${value.reply}`),
    },
    execute: async (args, exec) => dispatch.summarizeTask(exec.agent, args),
  }))

  ctx.tools.register(defineTool({
    name: 'assignment_list',
    host: 'independent',
    description: '列出本主控会话派发的全部任务及状态（running/completed/failed/cancelled/closed/interrupted）。',
    parameters: {},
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
          : value.tasks.map((task) => `${task.task_id} [${task.status}] ${task.title} — ${task.model}；会话 ${task.session_id}；${task.reported ? '已回报/已结束' : '执行中'}；${task.reply_excerpt}`).join('\n'),
      ),
    },
    execute: async (_args, exec) => dispatch.listTasks(exec.agent),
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
