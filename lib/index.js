/**
 * dsh-plugin-dispatch host half (full version, batch 1).
 *
 * Extends the thin dispatcher with the first full-Bunny batch:
 * - Spaces (事项): name, goal, project, and a real `context.md` file with the
 *   seven briefing sections. The coordinator preset gets tools to create and
 *   update spaces and to read/write `context.md`.
 * - Tasks belong to a space (`spaceId`); legacy thin tasks migrate into a
 *   `历史任务` space so older state never becomes unreachable.
 * - Persistent state (v2) holds spaces, tasks, deliverables and an activity
 *   feed; `GET /api/dsh-plugin-dispatch/workbench` feeds the full workbench UI.
 *
 * Earlier dispatch behavior is preserved: independent Flash + max task
 * sessions, `[任务回报]` delivered through `agent.followup()` (followup queues
 * behind a busy coordinator turn and wakes an idle one), dedupe keys, and a
 * lightweight state file that marks running tasks interrupted after restart.
 *
 * Interfaces intentionally reserved for later full-Bunny batches:
 * - task records carry `spaceId`, `deliverables` and a `verification` slot;
 * - spaces have stable IDs and on-disk `context.md`; activity entries carry
 *   `spaceId`/`taskId` so memory, reminders and gates can append to the feed;
 * - HTTP routes are versioned (`apiVersion: 1`) and separate list/detail data
 *   so a verification/workbench batch can add fields without breaking the UI.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import {
  applyContextUpdates,
  defaultContextMd,
  parseContextSections,
  renameContextTitle,
} from './context.js'

export const name = 'dsh-plugin-dispatch'
export const inject = ['agents', 'agentPresets']

const STATE_VERSION = 2
const INBOX_SPACE_ID = 's-inbox'
const LEGACY_SPACE_ID = 's-legacy'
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

function oneLine(value, max) {
  return truncate(String(value ?? '').replace(/\s+/g, ' ').trim(), max)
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

function storageDir() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'storages', 'dsh-plugin-dispatch')
}

function defaultStateFile() {
  return path.join(storageDir(), 'state.json')
}

function ensureTrailingNewline(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n')
  return text.endsWith('\n') ? text : `${text}\n`
}

function safeId(value) {
  const id = String(value ?? '')
  if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error(`非法 ID：${id}`)
  return id
}

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, file)
}

function normalizeDeliverable(item, index, now) {
  if (!item || typeof item !== 'object') return null
  const rawPath = typeof item.path === 'string' ? item.path.trim() : ''
  const name = pickString(item.name, rawPath ? path.basename(rawPath) : `交付物 ${index + 1}`)
  return {
    id: pickString(item.id, `d-${randomUUID().slice(0, 8)}`),
    name,
    path: rawPath,
    note: typeof item.note === 'string' ? item.note.trim() : '',
    addedAt: Number.isFinite(item.addedAt) ? item.addedAt : now,
  }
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
        queued: report.queued === true,
        ...(Number.isFinite(report.deliveredAt) ? { deliveredAt: report.deliveredAt } : {}),
      }))
    : []
  const deliverables = Array.isArray(item.deliverables)
    ? item.deliverables
        .map((entry, index) => normalizeDeliverable(entry, index, now))
        .filter(Boolean)
    : []
  return {
    id: String(item.id),
    spaceId: typeof item.spaceId === 'string' ? item.spaceId : '',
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
    deliverables,
    reply: typeof item.reply === 'string' ? item.reply : '',
    conclusion: typeof item.conclusion === 'string' ? item.conclusion : '',
    error: typeof item.error === 'string' ? item.error : '',
    reportError: typeof item.reportError === 'string' ? item.reportError : '',
    lastTurnReason: item.lastTurnReason ?? null,
    verification: item.verification && typeof item.verification === 'object' ? item.verification : null,
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    closedAt: Number.isFinite(item.closedAt) ? item.closedAt : null,
  }
}

function normalizeStoredSpace(item) {
  const now = Date.now()
  return {
    id: String(item.id),
    name: pickString(item.name, String(item.id)),
    goal: typeof item.goal === 'string' ? item.goal : '',
    project: typeof item.project === 'string' ? item.project : '',
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    contextUpdatedAt: Number.isFinite(item.contextUpdatedAt) ? item.contextUpdatedAt : Number.isFinite(item.updatedAt) ? item.updatedAt : now,
  }
}

function normalizeActivity(item) {
  if (!item || typeof item !== 'object') return null
  return {
    id: pickString(item.id, `a-${randomUUID().slice(0, 10)}`),
    at: Number.isFinite(item.at) ? item.at : Date.now(),
    type: pickString(item.type, 'event'),
    actor: pickString(item.actor, 'system'),
    title: typeof item.title === 'string' ? item.title : '',
    detail: typeof item.detail === 'string' ? item.detail : '',
    spaceId: typeof item.spaceId === 'string' ? item.spaceId : '',
    taskId: typeof item.taskId === 'string' ? item.taskId : '',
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
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/api/dsh-plugin-dispatch/workbench',
      handler: (req, res) => service.handleHttp(req, res),
    }), 'dsh-plugin-dispatch: /api/dsh-plugin-dispatch/workbench')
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
    const stateFile = pickString(config.stateFile, defaultStateFile())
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
      stateFile,
      legacyStateFile: pickString(config.legacyStateFile, path.join(path.dirname(stateFile), 'tasks.json')),
      spacesDir: pickString(config.spacesDir, path.join(path.dirname(stateFile), 'spaces')),
      activityLimit: pickNumber(config.activityLimit, 500),
      maxDeliverablesPerTask: pickNumber(config.maxDeliverablesPerTask, 50),
    }
    this.tasks = new Map()
    this.spaces = new Map()
    /** Newest-first activity feed persisted alongside state. */
    this.activity = []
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

  // ---------------------------------------------------------------------------
  // State loading & persistence
  // ---------------------------------------------------------------------------

  loadState() {
    let migrated = false
    const file = this.config.stateFile
    try {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
        const spaces = Array.isArray(parsed?.spaces) ? parsed.spaces : []
        for (const item of spaces) {
          if (!item || typeof item.id !== 'string') continue
          const space = normalizeStoredSpace(item)
          this.spaces.set(space.id, space)
        }
        const list = Array.isArray(parsed?.tasks) ? parsed.tasks : []
        for (const item of list) {
          if (!item || typeof item.id !== 'string') continue
          this.tasks.set(item.id, normalizeStoredTask(item))
        }
        const activity = Array.isArray(parsed?.activity) ? parsed.activity : []
        for (const item of activity) {
          const entry = normalizeActivity(item)
          if (entry) this.activity.push(entry)
        }
        this.activity = this.activity.slice(0, this.config.activityLimit)
      } else if (fs.existsSync(this.config.legacyStateFile)) {
        // Migrate thin-version tasks.json into v2 state without mutating the old file.
        const parsed = JSON.parse(fs.readFileSync(this.config.legacyStateFile, 'utf8'))
        const list = Array.isArray(parsed?.tasks) ? parsed.tasks : []
        for (const item of list) {
          if (!item || typeof item.id !== 'string') continue
          this.tasks.set(item.id, normalizeStoredTask(item))
        }
        if (this.tasks.size > 0) {
          const now = Date.now()
          const space = {
            id: LEGACY_SPACE_ID,
            name: '历史任务',
            goal: '从薄版迁移的任务及未归属历史任务',
            project: '',
            createdAt: now,
            updatedAt: now,
            contextUpdatedAt: now,
          }
          this.spaces.set(space.id, space)
          for (const task of this.tasks.values()) task.spaceId = space.id
          this.recordActivity({
            type: 'space.created',
            actor: 'system',
            spaceId: space.id,
            title: '迁移薄版历史任务',
            detail: `已迁移 ${this.tasks.size} 个任务到事项「历史任务」`,
          })
          migrated = true
        }
      }
    } catch (err) {
      this.warn('load state failed:', err?.message || err)
    }

    let changed = migrated
    if (this.ensureTaskSpaces()) changed = true
    let interrupted = false
    for (const record of this.tasks.values()) {
      if (record.status === 'running') {
        record.status = 'interrupted'
        record.error = 'dsh 已重启，任务执行中断（不自动恢复）'
        record.updatedAt = Date.now()
        interrupted = true
        changed = true
        this.recordActivity({
          type: 'task.interrupted',
          actor: 'system',
          spaceId: record.spaceId,
          taskId: record.id,
          title: `任务「${record.title}」因重启中断`,
          detail: '运行中的任务未自动恢复',
        })
      }
    }
    if (changed || interrupted) this.persist()
  }

  ensureTaskSpaces() {
    let changed = false
    let fallback = null
    for (const task of this.tasks.values()) {
      if (task.spaceId && this.spaces.has(task.spaceId)) continue
      if (!fallback) {
        fallback = this.spaces.get(LEGACY_SPACE_ID)
        if (!fallback) {
          const now = Date.now()
          fallback = {
            id: LEGACY_SPACE_ID,
            name: '历史任务',
            goal: '从薄版迁移的任务及未归属历史任务',
            project: '',
            createdAt: now,
            updatedAt: now,
            contextUpdatedAt: now,
          }
          this.spaces.set(fallback.id, fallback)
        }
      }
      task.spaceId = fallback.id
      task.updatedAt = Date.now()
      changed = true
    }
    return changed
  }

  serializableSpace(space) {
    return {
      id: space.id,
      name: space.name,
      goal: space.goal,
      project: space.project,
      createdAt: space.createdAt,
      updatedAt: space.updatedAt,
      contextUpdatedAt: space.contextUpdatedAt,
    }
  }

  serializable(record) {
    const space = this.spaces.get(record.spaceId)
    return {
      id: record.id,
      spaceId: record.spaceId,
      spaceName: space?.name ?? '',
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
      reports: record.reports.map((report) => ({ ...report })),
      deliverables: (record.deliverables ?? []).map((entry) => ({ ...entry })),
      reply: record.reply,
      conclusion: record.conclusion,
      error: record.error,
      reportError: record.reportError,
      lastTurnReason: record.lastTurnReason,
      verification: record.verification ?? null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      closedAt: record.closedAt,
    }
  }

  persist() {
    try {
      const file = this.config.stateFile
      const tasks = [...this.tasks.values()].map((record) => this.serializable(record))
      const spaces = [...this.spaces.values()].map((space) => this.serializableSpace(space))
      atomicWrite(file, JSON.stringify({
        version: STATE_VERSION,
        savedAt: Date.now(),
        spaces,
        tasks,
        activity: this.activity.slice(0, this.config.activityLimit),
      }, null, 2))
    } catch (err) {
      this.warn('persist state failed:', err?.message || err)
    }
  }

  // ---------------------------------------------------------------------------
  // Spaces & context.md
  // ---------------------------------------------------------------------------

  contextFilePath(space) {
    return path.join(this.config.spacesDir, safeId(space.id), 'context.md')
  }

  readSpaceContext(space) {
    try {
      const content = fs.readFileSync(this.contextFilePath(space), 'utf8')
      return content
    } catch (err) {
      if (err?.code !== 'ENOENT') this.warn('read context failed:', err?.message || err)
      return defaultContextMd(space.name)
    }
  }

  writeSpaceContextFile(space, content) {
    atomicWrite(this.contextFilePath(space), ensureTrailingNewline(content))
  }

  requireSpace(spaceId) {
    const id = String(spaceId ?? '').trim()
    const space = this.spaces.get(id)
    if (!space) throw new Error(`未找到事项：${id || '(空)'}（可用 space_list 查看）`)
    return space
  }

  ensureInboxSpace() {
    let space = this.spaces.get(INBOX_SPACE_ID)
    if (!space) {
      for (const item of this.spaces.values()) {
        if (item.name === '收件箱') {
          space = item
          break
        }
      }
    }
    if (space) return space
    const now = Date.now()
    space = {
      id: INBOX_SPACE_ID,
      name: '收件箱',
      goal: '未指定事项的任务归入此处',
      project: '',
      createdAt: now,
      updatedAt: now,
      contextUpdatedAt: now,
    }
    this.spaces.set(space.id, space)
    this.writeSpaceContextFile(space, defaultContextMd(space.name))
    this.recordActivity({
      type: 'space.created',
      actor: 'system',
      spaceId: space.id,
      title: `创建事项「${space.name}」`,
      detail: space.goal,
    })
    return space
  }

  resolveTaskSpace(spaceId) {
    const id = String(spaceId ?? '').trim()
    if (id) return this.requireSpace(id)
    return this.ensureInboxSpace()
  }

  createSpace(coordinator, args) {
    this.requireCoordinator(coordinator)
    const name = String(args?.name ?? '').trim()
    const goal = String(args?.goal ?? '').trim()
    if (!name) throw new Error('name 不能为空')
    if (!goal) throw new Error('goal 不能为空')
    for (const existing of this.spaces.values()) {
      if (existing.name === name) throw new Error(`已存在同名事项「${name}」（space_id: ${existing.id}），请直接使用或先更新`)
    }
    const project = typeof args?.project === 'string' ? args.project.trim() : ''
    const now = Date.now()
    const space = {
      id: `s-${randomUUID().slice(0, 8)}`,
      name,
      goal,
      project,
      createdAt: now,
      updatedAt: now,
      contextUpdatedAt: now,
    }
    const customContext = typeof args?.context_md === 'string' && args.context_md.trim() !== ''
    const content = customContext ? ensureTrailingNewline(args.context_md) : defaultContextMd(name)
    this.spaces.set(space.id, space)
    this.writeSpaceContextFile(space, content)
    this.recordActivity({
      type: 'space.created',
      actor: 'coordinator',
      spaceId: space.id,
      title: `创建事项「${space.name}」`,
      detail: [space.goal, space.project ? `项目：${space.project}` : ''].filter(Boolean).join(' · '),
    })
    this.persist()
    this.log(`space created ${space.id} (${space.name})`)
    return {
      space_id: space.id,
      name: space.name,
      goal: space.goal,
      project: space.project,
      context_path: this.contextFilePath(space),
      created_at: new Date(space.createdAt).toISOString(),
    }
  }

  updateSpace(coordinator, args) {
    this.requireCoordinator(coordinator)
    const space = this.requireSpace(args?.space_id)
    const changes = []
    const oldName = space.name
    const next = {}
    if (args?.name !== undefined) {
      const name = String(args.name).trim()
      if (!name) throw new Error('name 不能为空')
      for (const existing of this.spaces.values()) {
        if (existing.id !== space.id && existing.name === name) {
          throw new Error(`已存在同名事项「${name}」（space_id: ${existing.id}）`)
        }
      }
      next.name = name
    }
    if (args?.goal !== undefined) {
      const goal = String(args.goal).trim()
      if (!goal) throw new Error('goal 不能为空')
      next.goal = goal
    }
    if (args?.project !== undefined) next.project = String(args.project).trim()
    if (Object.keys(next).length === 0) throw new Error('至少提供 name / goal / project 之一')

    const beforeContext = next.name !== undefined && next.name !== oldName ? this.readSpaceContext(space) : ''
    const now = Date.now()
    if (next.name !== undefined && next.name !== oldName) {
      space.name = next.name
      changes.push('名称')
    }
    if (next.goal !== undefined && next.goal !== space.goal) {
      space.goal = next.goal
      changes.push('目标')
    }
    if (next.project !== undefined && next.project !== space.project) {
      space.project = next.project
      changes.push('关联项目')
    }
    space.updatedAt = now
    if (changes.includes('名称')) {
      this.writeSpaceContextFile(space, renameContextTitle(beforeContext, space.name))
      space.contextUpdatedAt = now
    }
    this.recordActivity({
      type: 'space.updated',
      actor: 'coordinator',
      spaceId: space.id,
      title: `更新事项「${space.name}」`,
      detail: changes.length > 0 ? `更新字段：${changes.join('、')}` : '无字段变化',
    })
    this.persist()
    return {
      space_id: space.id,
      name: space.name,
      goal: space.goal,
      project: space.project,
      updated_at: new Date(space.updatedAt).toISOString(),
    }
  }

  listSpaces(coordinator) {
    this.requireCoordinator(coordinator)
    const counts = this.taskCountsBySpace()
    const spaces = [...this.spaces.values()]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .map((space) => {
        const c = counts.get(space.id) ?? { total: 0, running: 0, awaiting: 0 }
        return {
          space_id: space.id,
          name: space.name,
          goal: space.goal,
          project: space.project,
          task_count: c.total,
          running_count: c.running,
          awaiting_count: c.awaiting,
          context_updated_at: new Date(space.contextUpdatedAt).toISOString(),
          updated_at: new Date(space.updatedAt).toISOString(),
        }
      })
    return { spaces }
  }

  readSpaceContextForCoordinator(coordinator, args) {
    this.requireCoordinator(coordinator)
    const space = this.requireSpace(args?.space_id)
    const content = this.readSpaceContext(space)
    return {
      space_id: space.id,
      name: space.name,
      content,
      context_path: this.contextFilePath(space),
      updated_at: new Date(space.contextUpdatedAt).toISOString(),
    }
  }

  writeSpaceContextForCoordinator(coordinator, args) {
    this.requireCoordinator(coordinator)
    const space = this.requireSpace(args?.space_id)
    const hasContent = typeof args?.content === 'string'
    const updates = Array.isArray(args?.updates) ? args.updates : []
    if (!hasContent && updates.length === 0) {
      throw new Error('请提供 content（整份重写）或 updates（按章节更新）')
    }
    let content = hasContent ? ensureTrailingNewline(args.content) : this.readSpaceContext(space)
    const labels = []
    if (updates.length > 0) {
      for (const update of updates) {
        if (!update || typeof update !== 'object') throw new Error('updates 的每一项都必须是对象')
        const section = String(update.section ?? '').trim()
        if (!section) throw new Error('updates[].section 不能为空')
        if (typeof update.content !== 'string') throw new Error('updates[].content 必须是字符串')
        labels.push(section)
      }
      content = applyContextUpdates(content, updates)
    }
    this.writeSpaceContextFile(space, content)
    const now = Date.now()
    space.contextUpdatedAt = now
    space.updatedAt = now
    const detail = hasContent
      ? (updates.length > 0 ? `整体重写，并更新章节：${labels.join('、')}` : '整体重写 context.md')
      : `更新章节：${labels.join('、')}`
    this.recordActivity({
      type: 'context.updated',
      actor: 'coordinator',
      spaceId: space.id,
      title: `更新事项简报「${space.name}」`,
      detail,
    })
    this.persist()
    return {
      space_id: space.id,
      name: space.name,
      content: ensureTrailingNewline(content),
      context_path: this.contextFilePath(space),
      updated_at: new Date(space.contextUpdatedAt).toISOString(),
    }
  }

  // ---------------------------------------------------------------------------
  // Activity feed
  // ---------------------------------------------------------------------------

  recordActivity(input) {
    const entry = normalizeActivity({
      id: `a-${randomUUID().slice(0, 10)}`,
      at: Date.now(),
      ...input,
    })
    if (!entry) return
    this.activity.unshift(entry)
    if (this.activity.length > this.config.activityLimit) {
      this.activity.length = this.config.activityLimit
    }
  }

  // ---------------------------------------------------------------------------
  // Coordinator validation
  // ---------------------------------------------------------------------------

  requireCoordinator(agent) {
    if (!agent) throw new Error('调度工具只能由主控会话调用')
    const presets = this.ctx.agentPresets
    const presetId = presets?.composedPreset?.(agent.ctx)
      ?? presets?.presetForSession?.(agent.session)
      ?? agent.session?.header?.agentPreset
    if (presetId !== this.config.coordinatorPreset) {
      throw new Error(`调度工具仅限主控预设（${this.config.coordinatorPreset}）使用，当前预设：${presetId ?? '未知'}`)
    }
    return agent
  }

  // ---------------------------------------------------------------------------
  // Tasks
  // ---------------------------------------------------------------------------

  async createTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const content = String(args?.content ?? '').trim()
    if (!content) throw new Error('content 不能为空：请写明要执行的任务内容')
    const space = this.resolveTaskSpace(args?.space_id)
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
      spaceId: space.id,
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
      deliverables: [],
      reply: '',
      conclusion: '',
      error: '',
      reportError: '',
      lastTurnReason: null,
      verification: null,
      createdAt: now,
      updatedAt: now,
      closedAt: null,
    }
    this.tasks.set(taskId, record)
    this.runtime.set(taskId, { agent: handle.agent, handle })
    space.updatedAt = now
    this.recordActivity({
      type: 'task.created',
      actor: 'coordinator',
      spaceId: space.id,
      taskId,
      title: `派发任务「${title}」`,
      detail: `事项「${space.name}」 · 执行会话 ${taskSessionId} · ${this.taskModelLabel()}`,
    })
    this.persist()

    try {
      this.startRound(record, this.buildInstruction(record))
    } catch (err) {
      record.status = 'failed'
      record.error = `发送任务指令失败：${err?.message || err}`
      record.updatedAt = Date.now()
      this.recordActivity({
        type: 'task.failed',
        actor: 'system',
        spaceId: record.spaceId,
        taskId: record.id,
        title: `任务「${record.title}」启动失败`,
        detail: record.error,
      })
      this.persist()
      throw new Error(record.error)
    }

    this.log(`created ${taskId} -> ${taskSessionId} (${this.taskModelLabel()}) space=${space.id}`)
    return {
      task_id: taskId,
      title,
      session_id: taskSessionId,
      status: record.status,
      model: this.taskModelLabel(),
      preset: presetId,
      space_id: space.id,
      space_name: space.name,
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
      queued: false,
    }
    record.reports.push(report)
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = Date.now()
    this.recordActivity({
      type: 'task.reported',
      actor: 'executor',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `任务「${record.title}」第 ${round} 轮${status === 'completed' ? '执行完成' : '执行失败'}`,
      detail: oneLine(record.error || record.reply || '', 180),
    })
    this.persist()
    this.log(`finished ${record.id} round=${round} status=${status}`)
    this.deliverReport(record, round, record.reports.length - 1)
  }

  formatReport(record, report) {
    const statusText = report.status === 'completed' ? 'completed（已完成）' : 'failed（失败）'
    const space = this.spaces.get(record.spaceId)
    const lines = [
      '[任务回报]',
      `task_id: ${record.id}`,
      `标题: ${record.title}`,
      space ? `所属事项: ${space.name}（${space.id}）` : `所属事项: ${record.spaceId || '(未归类)'}`,
      `状态: ${statusText}`,
      `轮次: ${report.round}`,
      `执行会话: ${record.taskSessionId}`,
      `模型: ${record.model}${record.reasoningEffort ? ` / effort=${record.reasoningEffort}` : ''}`,
      record.doneWhen ? `完成标准: ${record.doneWhen}` : null,
      report.error ? `错误: ${truncate(report.error, 400)}` : null,
      `最终回复:\n${report.reply || '(无文本回复)'}`,
      '',
      '请核对结果：确认完成用 assignment_summary 结案（如有交付物，请通过 deliverables 参数登记名称、路径和说明）；如需补充或返工用 assignment_send。',
      space ? '结案后请用 space_context_write 更新所属事项的 context.md（如 最新进展、进展、下一步）。' : null,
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
      report.queued = false
      report.queuedWhileBusy = busy
      report.deliveredAt = Date.now()
      record.reportError = ''
      record.updatedAt = Date.now()
      this.removePending(record.id, round, reportIndex)
      this.persist()
      this.log(`reported ${record.id} round=${round} busy=${busy}`)
    } catch (err) {
      report.delivered = false
      report.queued = true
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
          queued: false,
        }
        record.reports.push(report)
        this.recordActivity({
          type: 'task.reported',
          actor: 'system',
          spaceId: record.spaceId,
          taskId: record.id,
          title: `任务「${record.title}」执行失败`,
          detail: record.error,
        })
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

  taskCountsBySpace() {
    const counts = new Map()
    for (const task of this.tasks.values()) {
      const id = task.spaceId || ''
      const c = counts.get(id) ?? { total: 0, running: 0, awaiting: 0 }
      c.total += 1
      if (task.status === 'running') c.running += 1
      if (task.status === 'completed' || task.status === 'failed') c.awaiting += 1
      counts.set(id, c)
    }
    return counts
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
      this.recordActivity({
        type: 'task.sent',
        actor: 'coordinator',
        spaceId: record.spaceId,
        taskId: record.id,
        title: `向任务「${record.title}」追加指令`,
        detail: oneLine(message, 160),
      })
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
    this.recordActivity({
      type: 'task.sent',
      actor: 'coordinator',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `重启任务「${record.title}」第 ${round} 轮`,
      detail: oneLine(message, 160),
    })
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
    const conclusion = String(args?.conclusion ?? '').trim()
    record.status = 'closed'
    record.conclusion = conclusion
    record.closedAt = Date.now()
    record.updatedAt = Date.now()

    const incoming = Array.isArray(args?.deliverables) ? args.deliverables : []
    for (const item of incoming) {
      if (!item || typeof item !== 'object') continue
      const rawPath = typeof item.path === 'string' ? item.path.trim() : ''
      const name = String(item.name ?? '').trim() || (rawPath ? path.basename(rawPath) : '')
      const note = typeof item.note === 'string' ? item.note.trim() : ''
      if (!name && !rawPath) continue
      const existing = record.deliverables.find((entry) => entry.name === name && entry.path === rawPath)
      if (existing) {
        if (note) existing.note = note
        continue
      }
      if (record.deliverables.length >= this.config.maxDeliverablesPerTask) break
      record.deliverables.push({
        id: `d-${randomUUID().slice(0, 8)}`,
        name: name || rawPath,
        path: rawPath,
        note,
        addedAt: Date.now(),
      })
    }

    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = Date.now()
    this.recordActivity({
      type: 'task.closed',
      actor: 'coordinator',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `结案任务「${record.title}」`,
      detail: [conclusion || '主控核对通过', record.deliverables.length > 0 ? `交付物 ${record.deliverables.length} 项` : ''].filter(Boolean).join(' · '),
    })
    this.persist()
    this.log(`closed ${record.id}`)
    return {
      task_id: record.id,
      title: record.title,
      status: 'closed',
      previous_status: previous,
      conclusion: record.conclusion,
      reply: truncate(record.reply, 2000),
      deliverables: record.deliverables.map((entry) => ({
        name: entry.name,
        path: entry.path,
        note: entry.note,
      })),
    }
  }

  listTasks(coordinator, args = {}) {
    this.requireCoordinator(coordinator)
    const spaceFilter = typeof args?.space_id === 'string' && args.space_id.trim() !== ''
      ? args.space_id.trim()
      : ''
    if (spaceFilter) this.requireSpace(spaceFilter)
    const tasks = [...this.tasks.values()]
      .filter((task) => task.coordinatorId === coordinator.id)
      .filter((task) => !spaceFilter || task.spaceId === spaceFilter)
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((task) => {
        const space = this.spaces.get(task.spaceId)
        return {
          task_id: task.id,
          title: task.title,
          status: task.status,
          space_id: task.spaceId,
          space_name: space?.name ?? '',
          model: `${task.model}${task.reasoningEffort ? `/${task.reasoningEffort}` : ''}`,
          session_id: task.taskSessionId,
          reported: task.status !== 'running',
          reply_excerpt: truncate(task.reply, 200),
          created_at: new Date(task.createdAt).toISOString(),
          updated_at: new Date(task.updatedAt).toISOString(),
        }
      })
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
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = Date.now()
    this.recordActivity({
      type: 'task.cancelled',
      actor: 'coordinator',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `取消任务「${record.title}」`,
      detail: '主控取消了运行中的任务',
    })
    this.persist()
    this.log(`cancelled ${record.id}`)
    return { task_id: record.id, status: 'cancelled' }
  }

  // ---------------------------------------------------------------------------
  // HTTP API & snapshots
  // ---------------------------------------------------------------------------

  snapshot(sessionId) {
    return [...this.tasks.values()]
      .filter((task) => !sessionId || task.coordinatorId === sessionId)
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((task) => this.serializable(task))
  }

  workbenchSnapshot() {
    const taskCounts = this.taskCountsBySpace()
    const tasks = [...this.tasks.values()]
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((task) => this.serializable(task))
    const spaces = [...this.spaces.values()]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .map((space) => {
        const contextMd = this.readSpaceContext(space)
        const count = taskCounts.get(space.id) ?? { total: 0, running: 0, awaiting: 0 }
        return {
          ...this.serializableSpace(space),
          taskCount: count.total,
          runningCount: count.running,
          awaitingCount: count.awaiting,
          sections: parseContextSections(contextMd),
          contextPath: this.contextFilePath(space),
        }
      })
    const all = [...this.tasks.values()]
    const summary = {
      spaces: this.spaces.size,
      tasks: all.length,
      running: all.filter((task) => task.status === 'running').length,
      awaitingClose: all.filter((task) => task.status === 'completed' || task.status === 'failed').length,
      closed: all.filter((task) => task.status === 'closed').length,
      cancelled: all.filter((task) => task.status === 'cancelled').length,
      interrupted: all.filter((task) => task.status === 'interrupted').length,
    }
    return {
      apiVersion: 1,
      generatedAt: Date.now(),
      spaces,
      tasks,
      activity: this.activity.slice(0, 200).map((entry) => ({ ...entry })),
      summary,
    }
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
      let body
      if (url.pathname === '/api/dsh-plugin-dispatch/workbench') {
        body = JSON.stringify({ ok: true, ...this.workbenchSnapshot() })
      } else {
        const sessionId = url.searchParams.get('sessionId') || undefined
        const spaceId = url.searchParams.get('spaceId') || undefined
        let tasks = this.snapshot(sessionId)
        if (spaceId) tasks = tasks.filter((task) => task.spaceId === spaceId)
        body = JSON.stringify({ ok: true, tasks })
      }
      res.statusCode = 200
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch (err) {
      try {
        res.statusCode = 500
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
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
        this.recordActivity({
          type: 'task.interrupted',
          actor: 'system',
          spaceId: record.spaceId,
          taskId: record.id,
          title: `任务「${record.title}」因 dsh 停止中断`,
          detail: '运行中的任务未自动恢复',
        })
      }
    }
    this.persist()
  }
}
