/**
 * dsh-plugin-dispatch host half.
 *
 * Provides the `dispatch` service (task controller) used by the coordinator
 * preset tools (`assignment_create / send / summary / list / cancel`):
 * - creates independent task sessions under a configurable preset and model
 *   (default `deepseek-official/deepseek-flash` + `reasoningEffort: max`),
 * - waits for each task turn to settle and delivers a `[任务回报]` user message
 *   back to the coordinator session through `agent.followup()` (queued as its
 *   own turn when the coordinator is busy, never lost or duplicated),
 * - queues reports in memory when the coordinator session is not online and
 *   flushes them when that agent is created again,
 * - keeps task state in memory with a small state file only to mark unfinished
 *   tasks as `interrupted` after a restart (no resume),
 * - serves `GET /api/dsh-plugin-dispatch/tasks` for the browser task UI.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { installModelSelection } from '@deepseek-ai/dsh-agent'

export const name = 'dsh-plugin-dispatch'
export const inject = ['agents', 'agentPresets']

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function textOf(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
}

function truncate(value, max) {
  const text = String(value ?? '')
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 24))}\n…(已截断 ${text.length - max} 字符)`
}

function pickString(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

function pickNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

function userMessage(text) {
  return createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
}

function defaultStateFile() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'storages', 'dsh-plugin-dispatch', 'tasks.json')
}

function normalizeStoredTask(item) {
  const now = Date.now()
  const reports = Array.isArray(item.reports)
    ? item.reports.filter((report) => report && typeof report === 'object').map((report, index) => ({
        round: Number.isFinite(report.round) ? report.round : index + 1,
        status: pickString(report.status, 'failed'),
        reply: typeof report.reply === 'string' ? report.reply : '',
        error: typeof report.error === 'string' ? report.error : '',
        at: Number.isFinite(report.at) ? report.at : now,
        delivered: report.delivered === true,
        queuedWhileBusy: report.queuedWhileBusy === true,
        ...(Number.isFinite(report.deliveredAt) ? { deliveredAt: report.deliveredAt } : {}),
      }))
    : []
  return {
    id: String(item.id),
    title: pickString(item.title, String(item.id)),
    content: typeof item.content === 'string' ? item.content : '',
    doneWhen: typeof item.doneWhen === 'string' ? item.doneWhen : '',
    cwd: typeof item.cwd === 'string' ? item.cwd : '',
    coordinatorId: String(item.coordinatorId ?? ''),
    taskSessionId: typeof item.taskSessionId === 'string' ? item.taskSessionId : '',
    status: pickString(item.status, 'failed'),
    model: typeof item.model === 'string' ? item.model : '',
    reasoningEffort: typeof item.reasoningEffort === 'string' ? item.reasoningEffort : '',
    preset: typeof item.preset === 'string' ? item.preset : '',
    round: Number.isFinite(item.round) ? item.round : 1,
    reports,
    reply: typeof item.reply === 'string' ? item.reply : '',
    conclusion: typeof item.conclusion === 'string' ? item.conclusion : '',
    error: typeof item.error === 'string' ? item.error : '',
    reportError: typeof item.reportError === 'string' ? item.reportError : '',
    lastTurnReason: item.lastTurnReason ?? null,
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    closedAt: Number.isFinite(item.closedAt) ? item.closedAt : null,
  }
}

export function apply(ctx, config = {}) {
  const service = new DispatchService(ctx, config)
  ctx.provide('dispatch', service)
  ctx.effect(() => () => service.dispose(), 'dsh-plugin-dispatch: runtime')

  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/api/dsh-plugin-dispatch/tasks',
      handler: (req, res) => service.handleHttp(req, res),
    }), 'dsh-plugin-dispatch: /api/dsh-plugin-dispatch/tasks')
  })

  ctx.on('agent/created', ({ agent } = {}) => {
    if (agent?.id !== undefined) service.flushPending(String(agent.id))
  })
  ctx.on('agent/disposed', ({ agent } = {}) => {
    if (agent?.id !== undefined) service.handleAgentDisposed(String(agent.id))
  })
}

class DispatchService {
  constructor(ctx, config) {
    this.ctx = ctx
    this.config = {
      coordinatorPreset: pickString(config.coordinatorPreset, 'coordinator'),
      taskPreset: pickString(config.taskPreset, 'standard'),
      taskProvider: pickString(config.taskProvider, 'deepseek-official'),
      taskModel: pickString(config.taskModel, 'deepseek-flash'),
      taskReasoningEffort: config.taskReasoningEffort === undefined
        ? 'max'
        : (config.taskReasoningEffort === null || config.taskReasoningEffort === '' ? '' : String(config.taskReasoningEffort)),
      maxTasksPerCoordinator: pickNumber(config.maxTasksPerCoordinator, 20),
      reportMaxChars: pickNumber(config.reportMaxChars, 8000),
      taskTimeoutMs: pickNumber(config.taskTimeoutMs, 30 * 60 * 1000),
      stateFile: pickString(config.stateFile, defaultStateFile()),
    }
    this.tasks = new Map()
    /** taskId -> { agent, handle } for live task sessions in this process. */
    this.runtime = new Map()
    /** Delivery keys already sent to a coordinator, e.g. `t-xxx:1:0`. */
    this.delivered = new Set()
    /** coordinatorId -> [{ taskId, round, reportIndex }] waiting for the coordinator agent. */
    this.pending = new Map()
    this.disposed = false
    this.loadState()
  }

  log(...args) {
    try {
      console.log('[dsh-plugin-dispatch]', ...args)
    } catch {}
  }

  warn(...args) {
    try {
      console.warn('[dsh-plugin-dispatch]', ...args)
    } catch {}
  }

  taskModelLabel() {
    const { taskProvider, taskModel, taskReasoningEffort } = this.config
    return `${taskProvider}/${taskModel}${taskReasoningEffort ? ` (effort=${taskReasoningEffort})` : ''}`
  }

  loadState() {
    const file = this.config.stateFile
    try {
      if (!fs.existsSync(file)) return
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
      const list = Array.isArray(parsed?.tasks) ? parsed.tasks : []
      for (const item of list) {
        if (!item || typeof item.id !== 'string') continue
        this.tasks.set(item.id, normalizeStoredTask(item))
      }
      let changed = false
      for (const record of this.tasks.values()) {
        if (record.status === 'running') {
          record.status = 'interrupted'
          record.error = 'dsh 已重启，任务执行中断（不自动恢复）'
          record.updatedAt = Date.now()
          changed = true
        }
      }
      if (changed) this.persist()
    } catch (err) {
      this.warn('load state failed:', err?.message || err)
    }
  }

  serializable(record) {
    return {
      id: record.id,
      title: record.title,
      content: record.content,
      doneWhen: record.doneWhen,
      cwd: record.cwd,
      coordinatorId: record.coordinatorId,
      taskSessionId: record.taskSessionId,
      status: record.status,
      model: record.model,
      reasoningEffort: record.reasoningEffort,
      preset: record.preset,
      round: record.round,
      reports: record.reports,
      reply: record.reply,
      conclusion: record.conclusion,
      error: record.error,
      reportError: record.reportError,
      lastTurnReason: record.lastTurnReason,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      closedAt: record.closedAt,
    }
  }

  persist() {
    try {
      const file = this.config.stateFile
      fs.mkdirSync(path.dirname(file), { recursive: true })
      const tasks = [...this.tasks.values()].map((record) => this.serializable(record))
      const tmp = `${file}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, savedAt: Date.now(), tasks }, null, 2))
      fs.renameSync(tmp, file)
    } catch (err) {
      this.warn('persist state failed:', err?.message || err)
    }
  }

  requireCoordinator(agent) {
    if (!agent) throw new Error('assignment_* 工具只能由主控会话调用')
    const presets = this.ctx.agentPresets
    const presetId = presets?.composedPreset?.(agent.ctx)
      ?? presets?.presetForSession?.(agent.session)
      ?? agent.session?.header?.agentPreset
    if (presetId !== this.config.coordinatorPreset) {
      throw new Error(`assignment_* 工具仅限主控预设（${this.config.coordinatorPreset}）使用，当前预设：${presetId ?? '未知'}`)
    }
    return agent
  }

  async createTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const content = String(args?.content ?? '').trim()
    if (!content) throw new Error('content 不能为空：请写明要执行的任务内容')
    const active = [...this.tasks.values()]
      .filter((task) => task.coordinatorId === coordinator.id && task.status === 'running').length
    if (active >= this.config.maxTasksPerCoordinator) {
      throw new Error(`同时运行中的任务已达上限 ${this.config.maxTasksPerCoordinator}，请等待回报或先取消运行中的任务`)
    }

    const baseCwd = coordinator.session.header?.cwd || process.cwd()
    const cwd = args?.cwd ? path.resolve(baseCwd, String(args.cwd)) : baseCwd
    fs.mkdirSync(cwd, { recursive: true })

    const title = String(args?.title ?? '').trim() || content.replace(/\s+/g, ' ').slice(0, 40)
    const doneWhen = args?.done_when ? String(args.done_when).trim() : ''
    const { taskProvider, taskModel, taskReasoningEffort, taskPreset } = this.config

    const resolved = await this.ctx.agentPresets.resolve(taskPreset)
    if (resolved?.broken) throw new Error(`任务预设 ${taskPreset} 不可用：${resolved.broken}`)
    const presetId = resolved.id
    const agentOptions = {
      provider: taskProvider,
      model: taskModel,
      ...(taskReasoningEffort ? { reasoningEffort: taskReasoningEffort } : {}),
    }

    const taskId = `t-${randomUUID().slice(0, 8)}`
    const taskSessionId = `session-${randomUUID()}`
    let handle
    try {
      handle = await this.ctx.agents.create({
        sessionId: taskSessionId,
        meta: { cwd, agentPreset: presetId },
        agentOptions,
        setup: async (agentCtx) => {
          installModelSelection(agentCtx)
          await this.ctx.agentPresets.mount(agentCtx, presetId)
        },
      })
    } catch (err) {
      throw new Error(`创建任务执行会话失败：${err?.message || err}`)
    }

    const now = Date.now()
    const record = {
      id: taskId,
      title,
      content,
      doneWhen,
      cwd,
      coordinatorId: coordinator.id,
      taskSessionId,
      status: 'running',
      model: `${taskProvider}/${taskModel}`,
      reasoningEffort: taskReasoningEffort,
      preset: presetId,
      round: 1,
      reports: [],
      reply: '',
      conclusion: '',
      error: '',
      reportError: '',
      lastTurnReason: null,
      createdAt: now,
      updatedAt: now,
      closedAt: null,
    }
    this.tasks.set(taskId, record)
    this.runtime.set(taskId, { agent: handle.agent, handle })
    this.persist()

    try {
      this.startRound(record, this.buildInstruction(record))
    } catch (err) {
      record.status = 'failed'
      record.error = `发送任务指令失败：${err?.message || err}`
      record.updatedAt = Date.now()
      this.persist()
      throw new Error(record.error)
    }

    this.log(`created ${taskId} -> ${taskSessionId} (${this.taskModelLabel()})`)
    return {
      task_id: taskId,
      title,
      session_id: taskSessionId,
      status: record.status,
      model: this.taskModelLabel(),
      preset: presetId,
    }
  }

  buildInstruction(record) {
    const lines = [
      '你是被主控派发的执行会话。请直接完成下面的任务，不要向用户提问。',
      `任务 ID：${record.id}`,
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    lines.push(`工作目录：${record.cwd}`)
    lines.push('完成后请在最后一条回复里简明汇报：做了什么、产出文件/路径、以及验证结果；如遇到阻塞，请在最终回复中明确说明阻塞原因。')
    return lines.join('\n')
  }

  startRound(record, text) {
    const runtime = this.runtime.get(record.id)
    const agent = runtime?.agent
    if (!agent || this.ctx.agents.get(record.taskSessionId) !== agent) {
      throw new Error(`任务 ${record.id} 的执行会话已不在线`)
    }
    const round = record.round
    const startSeq = agent.session.seq
    record.status = 'running'
    record.updatedAt = Date.now()
    this.persist()
    agent.followup(userMessage(text))
    this.watchTask(record, round, startSeq)
  }

  async watchTask(record, round, startSeq) {
    const deadline = Date.now() + this.config.taskTimeoutMs
    try {
      for (;;) {
        if (this.disposed) return
        if (record.status !== 'running' || record.round !== round) return
        const runtime = this.runtime.get(record.id)
        const agent = runtime?.agent
        if (!agent) {
          this.finishTask(record, round, 'failed', record.reply, '执行会话已释放，任务中断')
          return
        }
        const events = await agent.session.readEvents(startSeq)
        const ended = events.some((event) => event.type === 'turn/end')
        if (ended && agent.status === 'idle') {
          await sleep(180)
          if (this.disposed || record.status !== 'running' || record.round !== round) return
          if (agent.status === 'idle') {
            const finalEvents = await agent.session.readEvents(startSeq)
            const assistantTexts = finalEvents
              .filter((event) => event.type === 'assistant/message')
              .map((event) => textOf(event.data?.message?.content ?? event.data?.content))
              .filter((text) => text.trim() !== '')
            const turnEnds = finalEvents.filter((event) => event.type === 'turn/end')
            const lastEnd = turnEnds[turnEnds.length - 1]
            const reason = lastEnd?.data?.reason ?? null
            const completed = reason?.kind === 'completed'
            const reply = assistantTexts[assistantTexts.length - 1] ?? ''
            const error = completed ? '' : `执行未正常完成：${reason ? JSON.stringify(reason) : '未找到 turn/end 事件'}`
            this.finishTask(record, round, completed ? 'completed' : 'failed', reply, error, reason)
            return
          }
        }
        if (Date.now() > deadline) {
          this.finishTask(record, round, 'failed', record.reply, `等待任务会话完成超时（${Math.round(this.config.taskTimeoutMs / 1000)}s）`)
          return
        }
        await sleep(350)
      }
    } catch (err) {
      if (record.status === 'running' && record.round === round) {
        this.finishTask(record, round, 'failed', record.reply, `监听任务执行失败：${err?.message || err}`)
      }
    }
  }

  finishTask(record, round, status, reply, error = '', reason = null) {
    if (record.status !== 'running' || record.round !== round) return
    record.status = status
    record.reply = reply || ''
    record.error = error || ''
    record.lastTurnReason = reason
    record.updatedAt = Date.now()
    record.reportError = ''
    const report = {
      round,
      status,
      reply: truncate(record.reply || '(无文本回复)', this.config.reportMaxChars),
      error: record.error || '',
      at: Date.now(),
      delivered: false,
      queuedWhileBusy: false,
    }
    record.reports.push(report)
    this.persist()
    this.log(`finished ${record.id} round=${round} status=${status}`)
    this.deliverReport(record, round, record.reports.length - 1)
  }

  formatReport(record, report) {
    const statusText = report.status === 'completed' ? 'completed（已完成）' : 'failed（失败）'
    const lines = [
      '[任务回报]',
      `task_id: ${record.id}`,
      `标题: ${record.title}`,
      `状态: ${statusText}`,
      `轮次: ${report.round}`,
      `执行会话: ${record.taskSessionId}`,
      `模型: ${record.model}${record.reasoningEffort ? ` / effort=${record.reasoningEffort}` : ''}`,
      record.doneWhen ? `完成标准: ${record.doneWhen}` : null,
      report.error ? `错误: ${truncate(report.error, 400)}` : null,
      `最终回复:\n${report.reply || '(无文本回复)'}`,
      '',
      '请核对结果：确认完成用 assignment_summary 结案；如需补充或返工用 assignment_send。',
    ].filter(Boolean)
    return lines.join('\n')
  }

  deliverReport(record, round, reportIndex) {
    if (this.disposed) return
    const report = record.reports[reportIndex]
    if (!report) return
    const key = `${record.id}:${round}:${reportIndex}`
    if (this.delivered.has(key)) return
    const coordinator = this.ctx.agents.get(record.coordinatorId)
    if (!coordinator) {
      report.delivered = false
      report.queued = true
      record.reportError = '主控会话当前不在线，回报已排队等待主控上线'
      record.updatedAt = Date.now()
      this.queuePending(record.coordinatorId, { taskId: record.id, round, reportIndex })
      this.persist()
      return
    }
    try {
      const busy = coordinator.status === 'running'
      coordinator.followup(userMessage(this.formatReport(record, report)))
      this.delivered.add(key)
      report.delivered = true
      report.queuedWhileBusy = busy
      report.deliveredAt = Date.now()
      record.reportError = ''
      record.updatedAt = Date.now()
      this.removePending(record.id, round, reportIndex)
      this.persist()
      this.log(`reported ${record.id} round=${round} busy=${busy}`)
    } catch (err) {
      report.delivered = false
      record.reportError = `回报投递失败：${err?.message || err}`
      record.updatedAt = Date.now()
      this.queuePending(record.coordinatorId, { taskId: record.id, round, reportIndex })
      this.persist()
    }
  }

  queuePending(coordinatorId, item) {
    const list = this.pending.get(coordinatorId) ?? []
    if (!list.some((entry) => entry.taskId === item.taskId && entry.round === item.round && entry.reportIndex === item.reportIndex)) {
      list.push(item)
    }
    this.pending.set(coordinatorId, list)
  }

  removePending(taskId, round, reportIndex) {
    for (const [coordinatorId, list] of this.pending) {
      const next = list.filter((entry) => !(entry.taskId === taskId && entry.round === round && entry.reportIndex === reportIndex))
      if (next.length === 0) this.pending.delete(coordinatorId)
      else this.pending.set(coordinatorId, next)
    }
  }

  flushPending(coordinatorId) {
    if (this.disposed) return
    const items = this.pending.get(coordinatorId)
    if (!items || items.length === 0) return
    if (!this.ctx.agents.get(coordinatorId)) return
    this.pending.delete(coordinatorId)
    this.log(`flushing ${items.length} pending report(s) to ${coordinatorId}`)
    for (const item of items) {
      const record = this.tasks.get(item.taskId)
      if (!record) continue
      const report = record.reports[item.reportIndex]
      if (!report) continue
      if (report.delivered) continue
      this.deliverReport(record, item.round, item.reportIndex)
    }
  }

  handleAgentDisposed(agentId) {
    for (const record of this.tasks.values()) {
      if (record.taskSessionId !== agentId || record.status !== 'running') continue
      const runtime = this.runtime.get(record.id)
      if (runtime && String(runtime.agent?.id) === agentId) {
        this.runtime.delete(record.id)
        record.status = 'failed'
        record.error = '执行会话已关闭，任务中断'
        record.updatedAt = Date.now()
        const report = {
          round: record.round,
          status: 'failed',
          reply: record.reply || '(无文本回复)',
          error: record.error,
          at: Date.now(),
          delivered: false,
          queuedWhileBusy: false,
        }
        record.reports.push(report)
        this.persist()
        this.deliverReport(record, record.round, record.reports.length - 1)
      }
    }
  }

  getRecord(taskId) {
    const record = this.tasks.get(String(taskId ?? ''))
    if (!record) throw new Error(`未找到任务：${taskId}（可用 assignment_list 查看）`)
    return record
  }

  async sendToTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案，不能再发送指令`)
    if (record.status === 'cancelled') throw new Error(`任务 ${record.id} 已取消，不能再发送指令`)
    const message = String(args?.message ?? '').trim()
    if (!message) throw new Error('message 不能为空')
    const runtime = this.runtime.get(record.id)
    const agent = runtime?.agent
    if (!agent || this.ctx.agents.get(record.taskSessionId) !== agent) {
      throw new Error(`任务 ${record.id} 的执行会话已不在线${record.status === 'interrupted' ? '（dsh 重启后未恢复）' : ''}`)
    }
    if (record.status === 'running') {
      agent.followup(userMessage(message))
      record.updatedAt = Date.now()
      this.persist()
      return { task_id: record.id, status: 'running', note: '已追加到运行中的任务会话（下一轮处理）' }
    }
    const round = record.round + 1
    record.round = round
    record.status = 'running'
    record.reply = ''
    record.error = ''
    record.conclusion = ''
    record.closedAt = null
    record.updatedAt = Date.now()
    this.persist()
    const startSeq = agent.session.seq
    try {
      agent.followup(userMessage(message))
    } catch (err) {
      record.status = 'failed'
      record.error = `发送指令失败：${err?.message || err}`
      record.updatedAt = Date.now()
      this.persist()
      throw new Error(record.error)
    }
    this.watchTask(record, round, startSeq)
    this.log(`resent ${record.id} round=${round}`)
    return { task_id: record.id, status: 'running', note: `已重新启动该执行会话（第 ${round} 轮）` }
  }

  async summarizeTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    if (record.status === 'running') throw new Error(`任务 ${record.id} 仍在运行，请等待回报或先 assignment_cancel`)
    if (record.status === 'cancelled') throw new Error(`任务 ${record.id} 已取消，无法结案`)
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案`)
    const previous = record.status
    record.status = 'closed'
    record.conclusion = String(args?.conclusion ?? '').trim()
    record.closedAt = Date.now()
    record.updatedAt = Date.now()
    this.persist()
    this.log(`closed ${record.id}`)
    return {
      task_id: record.id,
      title: record.title,
      status: 'closed',
      previous_status: previous,
      conclusion: record.conclusion,
      reply: truncate(record.reply, 2000),
    }
  }

  listTasks(coordinator) {
    this.requireCoordinator(coordinator)
    const tasks = [...this.tasks.values()]
      .filter((task) => task.coordinatorId === coordinator.id)
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((task) => ({
        task_id: task.id,
        title: task.title,
        status: task.status,
        model: `${task.model}${task.reasoningEffort ? `/${task.reasoningEffort}` : ''}`,
        session_id: task.taskSessionId,
        reported: task.status !== 'running',
        reply_excerpt: truncate(task.reply, 200),
        created_at: new Date(task.createdAt).toISOString(),
        updated_at: new Date(task.updatedAt).toISOString(),
      }))
    return { tasks }
  }

  cancelTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    if (record.status === 'cancelled') return { task_id: record.id, status: 'cancelled' }
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案，无法取消`)
    if (record.status !== 'running') throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，无需取消`)
    record.status = 'cancelled'
    record.updatedAt = Date.now()
    try {
      this.runtime.get(record.id)?.agent?.cancel({ kind: 'user' })
    } catch (err) {
      this.warn(`cancel ${record.id} failed:`, err?.message || err)
    }
    this.persist()
    this.log(`cancelled ${record.id}`)
    return { task_id: record.id, status: 'cancelled' }
  }

  snapshot(sessionId) {
    return [...this.tasks.values()]
      .filter((task) => !sessionId || task.coordinatorId === sessionId)
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((task) => ({ ...this.serializable(task) }))
  }

  handleHttp(req, res) {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify({ ok: false, error: 'method not allowed' }))
        return
      }
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const sessionId = url.searchParams.get('sessionId') || undefined
      const body = JSON.stringify({ ok: true, tasks: this.snapshot(sessionId) })
      res.statusCode = 200
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch (err) {
      try {
        res.statusCode = 500
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }))
      } catch {}
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const record of this.tasks.values()) {
      if (record.status === 'running') {
        record.status = 'interrupted'
        record.error = 'dsh 已停止，任务中断（不自动恢复）'
        record.updatedAt = Date.now()
      }
    }
    this.persist()
  }
}
