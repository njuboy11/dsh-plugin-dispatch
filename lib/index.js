/**
 * dsh-plugin-dispatch host half — full Bunny batches 1-4.
 *
 * Batch 1: spaces with on-disk `context.md`, task ownership, deliverables,
 *          activity feed, native workbench API.
 * Batch 2: machine checks for completion criteria, verification gate on close,
 *          read-only independent review (dedicated `reviewer` preset), rework
 *          history and open issues.
 * Batch 3: explicit task state machine (queued / running / verifying / closed /
 *          stopped / cancelled / taken_over), automatic failure retry with a
 *          cap, persisted pending-delivery queue with restart recovery,
 *          coalesced delivery while the coordinator is busy and dedupe keys.
 * Batch 4: authenticated workbench write operations, memory ledger
 *          (corrections / constraints / open questions), persisted one-off
 *          reminders and periodic tasks that wake the coordinator as a new
 *          turn, task report files, deliverable existence checks on closure,
 *          and native dsh user-question support for coordinator decisions.
 *
 * Earlier dispatch behavior is preserved: independent Flash + max task
 * sessions, `[任务回报]` delivered through `agent.followup()`.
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
import { checksSummary, normalizeChecks, runChecks } from './checks.js'
import { buildReviewPrompt, parseReviewReply, truncateText } from './review.js'

export const name = 'dsh-plugin-dispatch'
export const inject = ['agents', 'agentPresets']

const STATE_VERSION = 6
const INBOX_SPACE_ID = 's-inbox'
const LEGACY_SPACE_ID = 's-legacy'
const CORDIS_ORIGINAL = Symbol.for('cordis.original')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const TASK_STATUSES = Object.freeze([
  'queued',
  'running',
  'verifying',
  'closed',
  'stopped',
  'cancelled',
  'taken_over',
])

const TASK_TRANSITIONS = Object.freeze({
  queued: new Set(['running', 'stopped', 'cancelled', 'taken_over']),
  running: new Set(['verifying', 'queued', 'stopped', 'cancelled', 'taken_over']),
  verifying: new Set(['queued', 'closed', 'stopped', 'cancelled', 'taken_over']),
  stopped: new Set(['queued', 'cancelled', 'taken_over']),
  taken_over: new Set(['closed', 'cancelled']),
  closed: new Set(),
  cancelled: new Set(),
})

const NON_TERMINAL = new Set(['queued', 'running', 'verifying'])

const FAILURE_TYPES = Object.freeze(['empty_turn', 'timeout', 'model_error'])

function normalizeFailureType(raw) {
  const value = String(raw ?? '').trim()
  return FAILURE_TYPES.includes(value) ? value : ''
}

function failureTypeLabel(type) {
  switch (type) {
    case 'empty_turn': return '模型回合空转'
    case 'timeout': return '执行超时'
    case 'model_error': return '模型/执行错误'
    default: return ''
  }
}

function failureFallbackReply(type) {
  switch (type) {
    case 'empty_turn': return '（模型回合空转，未产生文本回复）'
    case 'timeout': return '（执行超时，未产生最终文本回复）'
    case 'model_error': return '（执行失败，未产生最终文本回复）'
    default: return '（本轮无最终文本回复）'
  }
}

function textOf(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
}

function hasToolCallBlock(content) {
  if (!Array.isArray(content)) return false
  return content.some((block) => block && (block.type === 'tool-call' || block.type === 'tool_use' || block.type === 'tool_call'))
}

function inspectAssistantEvent(event) {
  const empty = {
    event: null,
    message: null,
    content: [],
    text: '',
    hasNonEmptyText: false,
    hasToolCall: false,
    reasoningText: '',
    reasoningChars: 0,
    hasDsmlMarker: false,
    responseId: '',
    provider: '',
    model: '',
  }
  if (!event || event.type !== 'assistant/message') return empty
  const data = event.data && typeof event.data === 'object' ? event.data : {}
  const message = data.message && typeof data.message === 'object' ? data.message : data
  const content = Array.isArray(message.content) ? message.content : (Array.isArray(data.content) ? data.content : [])
  const text = textOf(content)
  const reasoningText = content
    .filter((block) => block && (block.type === 'reasoning' || block.type === 'thinking') && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
  const source = message.source && typeof message.source === 'object' ? message.source : {}
  const response = source.replayState?.response ?? data.replayState?.response ?? null
  const responseId = pickString(
    source.responseId,
    pickString(
      response?.responseId,
      pickString(data.responseId, pickString(message.responseId, '')),
    ),
  )
  return {
    event,
    message,
    content,
    text,
    hasNonEmptyText: text.trim() !== '',
    hasToolCall: hasToolCallBlock(content),
    reasoningText,
    reasoningChars: reasoningText.length,
    hasDsmlMarker: /DSML/i.test(reasoningText),
    responseId,
    provider: pickString(source.provider, pickString(response?.provider, '')),
    model: pickString(source.model, pickString(response?.model, '')),
  }
}

function findFollowupTurnInfo(events, messageId) {
  let currentTurn = null
  let currentStartSeq = null
  let firstTurn = null
  for (const event of events) {
    if (!event || typeof event !== 'object') continue
    if (event.type === 'turn/start') {
      const turn = Number.isFinite(event.data?.turn) ? event.data.turn : null
      currentTurn = turn
      currentStartSeq = Number.isFinite(event.seq) ? event.seq : null
      if (!firstTurn && turn !== null) firstTurn = { turn, startSeq: currentStartSeq }
      if (!messageId && firstTurn) return firstTurn
      continue
    }
    if (event.type !== 'user/message') continue
    if (!messageId) continue
    const id = event.data?.id ?? event.data?.message?.id ?? event.data?.messageId ?? ''
    if (id === messageId && currentTurn !== null) {
      return { turn: currentTurn, startSeq: currentStartSeq }
    }
  }
  return null
}

function targetTurnEndEvent(events, turnInfo) {
  if (!turnInfo) return null
  return events.find((event) => event && event.type === 'turn/end'
    && event.data?.turn === turnInfo.turn
    && (!Number.isFinite(turnInfo.startSeq) || !Number.isFinite(event.seq) || event.seq > turnInfo.startSeq)) ?? null
}

function assistantEventsInTurn(events, turnInfo, endEvent) {
  if (!turnInfo || !endEvent) return []
  return events.filter((event) => event && event.type === 'assistant/message'
    && event.data?.turn === turnInfo.turn
    && (!Number.isFinite(turnInfo.startSeq) || !Number.isFinite(event.seq) || event.seq > turnInfo.startSeq)
    && (!Number.isFinite(endEvent.seq) || !Number.isFinite(event.seq) || event.seq < endEvent.seq))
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

function parseModelLabel(label, fallbackProvider, fallbackModel) {
  const text = String(label ?? '')
  const index = text.indexOf('/')
  if (index > 0) return { provider: text.slice(0, index), model: text.slice(index + 1) }
  return { provider: fallbackProvider, model: fallbackModel }
}

function emptyVerification() {
  return {
    status: 'pending',
    checks: [],
    total: 0,
    passed: 0,
    failed: 0,
    checkedAt: null,
    review: null,
    reviewHistory: [],
    manual: null,
  }
}

function normalizeCheckResult(item) {
  if (!item || typeof item !== 'object') return null
  return {
    index: Number.isFinite(item.index) ? item.index : 0,
    type: typeof item.type === 'string' ? item.type : '',
    label: typeof item.label === 'string' ? item.label : '',
    path: typeof item.path === 'string' ? item.path : '',
    resolvedPath: typeof item.resolvedPath === 'string' ? item.resolvedPath : '',
    value: typeof item.value === 'string' ? item.value : '',
    caseSensitive: item.caseSensitive !== false,
    status: item.status === 'passed' ? 'passed' : 'failed',
    detail: typeof item.detail === 'string' ? item.detail : '',
    checkedAt: Number.isFinite(item.checkedAt) ? item.checkedAt : null,
  }
}

function normalizeReview(item) {
  if (!item || typeof item !== 'object') return null
  const status = ['running', 'passed', 'failed', 'error'].includes(item.status) ? item.status : 'error'
  return {
    reviewId: pickString(item.reviewId, `r-${randomUUID().slice(0, 8)}`),
    status,
    round: Number.isFinite(item.round) ? item.round : 1,
    reviewSessionId: typeof item.reviewSessionId === 'string' ? item.reviewSessionId : '',
    summary: typeof item.summary === 'string' ? item.summary : '',
    evidence: Array.isArray(item.evidence) ? item.evidence.map(String).filter(Boolean) : [],
    issues: Array.isArray(item.issues) ? item.issues.map(String).filter(Boolean) : [],
    rawReply: typeof item.rawReply === 'string' ? item.rawReply : '',
    error: typeof item.error === 'string' ? item.error : '',
    focus: typeof item.focus === 'string' ? item.focus : '',
    autoRework: item.autoRework === true,
    model: typeof item.model === 'string' ? item.model : '',
    startedAt: Number.isFinite(item.startedAt) ? item.startedAt : null,
    finishedAt: Number.isFinite(item.finishedAt) ? item.finishedAt : null,
    delivered: item.delivered === true,
    deliveredAt: Number.isFinite(item.deliveredAt) ? item.deliveredAt : null,
    shouldDeliver: item.shouldDeliver === true,
    deliveryKey: typeof item.deliveryKey === 'string' ? item.deliveryKey : '',
  }
}

function normalizeManual(item) {
  if (!item || typeof item !== 'object') return null
  return {
    conclusion: typeof item.conclusion === 'string' ? item.conclusion : '',
    evidence: Array.isArray(item.evidence) ? item.evidence.map(String).filter(Boolean) : [],
    openIssues: Array.isArray(item.openIssues) ? item.openIssues.map(String).filter(Boolean) : [],
    at: Number.isFinite(item.at) ? item.at : null,
  }
}

function normalizeVerification(item) {
  if (!item || typeof item !== 'object') return emptyVerification()
  const checks = Array.isArray(item.checks) ? item.checks.map(normalizeCheckResult).filter(Boolean) : []
  const total = Number.isFinite(item.total) ? item.total : checks.length
  const passed = Number.isFinite(item.passed) ? item.passed : checks.filter((c) => c.status === 'passed').length
  const failed = Number.isFinite(item.failed) ? item.failed : Math.max(0, total - passed)
  return {
    status: typeof item.status === 'string' ? item.status : (total === 0 ? 'pending' : 'failed'),
    checks,
    total,
    passed,
    failed,
    checkedAt: Number.isFinite(item.checkedAt) ? item.checkedAt : null,
    review: normalizeReview(item.review),
    reviewHistory: Array.isArray(item.reviewHistory) ? item.reviewHistory.map(normalizeReview).filter(Boolean) : [],
    manual: normalizeManual(item.manual),
  }
}

function normalizeDeliverable(item, index, now) {
  if (!item || typeof item !== 'object') return null
  const rawPath = typeof item.path === 'string' ? item.path.trim() : ''
  const name = pickString(item.name, rawPath ? path.basename(rawPath) : `交付物 ${index + 1}`)
  return {
    id: pickString(item.id, `d-${randomUUID().slice(0, 8)}`),
    name,
    path: rawPath,
    resolvedPath: typeof item.resolvedPath === 'string' ? item.resolvedPath : '',
    exists: item.exists === true ? true : (item.exists === false ? false : null),
    size: Number.isFinite(item.size) ? item.size : null,
    isDir: item.isDir === true,
    checkedAt: Number.isFinite(item.checkedAt) ? item.checkedAt : null,
    error: typeof item.error === 'string' ? item.error : '',
    note: typeof item.note === 'string' ? item.note.trim() : '',
    addedAt: Number.isFinite(item.addedAt) ? item.addedAt : now,
  }
}

function normalizeReportFile(file) {
  if (!file || typeof file !== 'object') return null
  return {
    path: typeof file.path === 'string' ? file.path : '',
    resolvedPath: typeof file.resolvedPath === 'string' ? file.resolvedPath : '',
    exists: file.exists === true,
    size: Number.isFinite(file.size) ? file.size : 0,
    content: typeof file.content === 'string' ? file.content : '',
    truncated: file.truncated === true,
    readAt: Number.isFinite(file.readAt) ? file.readAt : null,
    error: typeof file.error === 'string' ? file.error : '',
  }
}

function normalizeReport(report, index, now) {
  if (!report || typeof report !== 'object') return null
  return {
    round: Number.isFinite(report.round) ? report.round : index + 1,
    status: pickString(report.status, 'failed'),
    reply: typeof report.reply === 'string' ? report.reply : '',
    error: typeof report.error === 'string' ? report.error : '',
    failureType: normalizeFailureType(report.failureType),
    at: Number.isFinite(report.at) ? report.at : now,
    delivered: report.delivered === true,
    queuedWhileBusy: report.queuedWhileBusy === true,
    queued: report.queued === true,
    suppressed: report.suppressed === true,
    autoRetry: report.autoRetry === true,
    deliveryKey: typeof report.deliveryKey === 'string' ? report.deliveryKey : '',
    file: normalizeReportFile(report.file),
    ...(Number.isFinite(report.deliveredAt) ? { deliveredAt: report.deliveredAt } : {}),
  }
}

function normalizeMemoryType(raw) {
  const key = String(raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  if (key === 'correction' || key === '纠正' || key === '纠错') return 'correction'
  if (key === 'constraint' || key === '约束' || key === '约束条件') return 'constraint'
  if (key === 'open_question' || key === 'openquestion' || key === 'question' || key === '待答问题' || key === '待答') return 'open_question'
  return ''
}

function normalizeMemory(item, now = Date.now()) {
  if (!item || typeof item !== 'object') return null
  const text = typeof item.text === 'string' ? item.text.trim() : ''
  if (!text) return null
  const type = normalizeMemoryType(item.type) || 'correction'
  const status = item.status === 'closed' ? 'closed' : 'open'
  return {
    id: pickString(item.id, `m-${randomUUID().slice(0, 8)}`),
    type,
    text,
    note: typeof item.note === 'string' ? item.note : '',
    spaceId: typeof item.spaceId === 'string' ? item.spaceId : '',
    status,
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    closedAt: Number.isFinite(item.closedAt) ? item.closedAt : (status === 'closed' ? now : null),
    closedNote: typeof item.closedNote === 'string' ? item.closedNote : '',
  }
}

function normalizeReminder(item, now = Date.now()) {
  if (!item || typeof item !== 'object') return null
  const title = typeof item.title === 'string' ? item.title.trim() : ''
  const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
  if (!title && !prompt) return null
  const kind = item.kind === 'periodic' ? 'periodic' : 'one_off'
  const status = ['scheduled', 'done', 'cancelled', 'paused'].includes(item.status) ? item.status : 'scheduled'
  const intervalMs = kind === 'periodic'
    ? (Number.isFinite(item.intervalMs) && item.intervalMs > 0 ? item.intervalMs : 60 * 1000)
    : 0
  return {
    id: pickString(item.id, `rem-${randomUUID().slice(0, 8)}`),
    kind,
    title: title || prompt.slice(0, 40),
    prompt: prompt || title,
    coordinatorId: String(item.coordinatorId ?? ''),
    spaceId: typeof item.spaceId === 'string' ? item.spaceId : '',
    dueAt: Number.isFinite(item.dueAt) ? item.dueAt : null,
    intervalMs,
    nextRunAt: Number.isFinite(item.nextRunAt) ? item.nextRunAt : null,
    status,
    lastFiredAt: Number.isFinite(item.lastFiredAt) ? item.lastFiredAt : null,
    fireCount: Number.isFinite(item.fireCount) ? item.fireCount : 0,
    lastDeliveryKey: typeof item.lastDeliveryKey === 'string' ? item.lastDeliveryKey : '',
    lastDeliveredAt: Number.isFinite(item.lastDeliveredAt) ? item.lastDeliveredAt : null,
    deliveryCount: Number.isFinite(item.deliveryCount) ? item.deliveryCount : 0,
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    cancelledAt: Number.isFinite(item.cancelledAt) ? item.cancelledAt : null,
    cancelReason: typeof item.cancelReason === 'string' ? item.cancelReason : '',
  }
}

function normalizeTaskStatus(raw) {
  const value = String(raw ?? '')
  if (value === 'completed') return { status: 'verifying', stopReason: '' }
  if (value === 'failed') return { status: 'stopped', stopReason: 'legacy_failed' }
  if (value === 'interrupted') return { status: 'stopped', stopReason: 'legacy_interrupted' }
  if (TASK_STATUSES.includes(value)) return { status: value, stopReason: '' }
  return { status: 'stopped', stopReason: 'legacy_unknown' }
}

function normalizeStoredTask(item) {
  const now = Date.now()
  const reports = Array.isArray(item.reports)
    ? item.reports.map((report, index) => normalizeReport(report, index, now)).filter(Boolean)
    : []
  const deliverables = Array.isArray(item.deliverables)
    ? item.deliverables
        .map((entry, index) => normalizeDeliverable(entry, index, now))
        .filter(Boolean)
    : []
  let checks = []
  if (Array.isArray(item.checks)) {
    try { checks = normalizeChecks(item.checks) } catch { checks = [] }
  }
  const statusInfo = normalizeTaskStatus(item.status)
  const parsedModel = parseModelLabel(item.model, 'deepseek-official', 'deepseek-flash')
  const verification = normalizeVerification(item.verification)
  const reworkHistory = Array.isArray(item.reworkHistory)
    ? item.reworkHistory.filter((entry) => entry && typeof entry === 'object').map((entry) => ({
        round: Number.isFinite(entry.round) ? entry.round : 1,
        at: Number.isFinite(entry.at) ? entry.at : now,
        source: pickString(entry.source, 'coordinator'),
        feedback: typeof entry.feedback === 'string' ? entry.feedback : '',
        issues: Array.isArray(entry.issues) ? entry.issues.map(String).filter(Boolean) : [],
        reviewId: typeof entry.reviewId === 'string' ? entry.reviewId : '',
      }))
    : []
  const statusHistory = Array.isArray(item.statusHistory)
    ? item.statusHistory.filter((h) => h && typeof h === 'object').slice(-50)
    : []
  return {
    id: String(item.id),
    spaceId: typeof item.spaceId === 'string' ? item.spaceId : '',
    title: pickString(item.title, String(item.id)),
    content: typeof item.content === 'string' ? item.content : '',
    doneWhen: typeof item.doneWhen === 'string' ? item.doneWhen : '',
    reportPath: typeof item.reportPath === 'string' ? item.reportPath : '',
    checks,
    cwd: typeof item.cwd === 'string' ? item.cwd : '',
    coordinatorId: String(item.coordinatorId ?? ''),
    taskSessionId: typeof item.taskSessionId === 'string' ? item.taskSessionId : '',
    status: statusInfo.status,
    stopReason: typeof item.stopReason === 'string' && item.stopReason ? item.stopReason : statusInfo.stopReason,
    queueReason: typeof item.queueReason === 'string' ? item.queueReason : '',
    queuedAt: Number.isFinite(item.queuedAt) ? item.queuedAt : null,
    pendingPrompt: typeof item.pendingPrompt === 'string' ? item.pendingPrompt : '',
    resumeRequested: item.resumeRequested === true,
    provider: pickString(item.provider, parsedModel.provider),
    modelName: pickString(item.modelName, parsedModel.model),
    model: typeof item.model === 'string' && item.model ? item.model : `${parsedModel.provider}/${parsedModel.model}`,
    reasoningEffort: typeof item.reasoningEffort === 'string' ? item.reasoningEffort : '',
    preset: typeof item.preset === 'string' ? item.preset : '',
    round: Number.isFinite(item.round) ? item.round : 1,
    retryCount: Number.isFinite(item.retryCount) ? item.retryCount : 0,
    reworkCount: Number.isFinite(item.reworkCount) ? item.reworkCount : 0,
    resumeCount: Number.isFinite(item.resumeCount) ? item.resumeCount : 0,
    emptyContinueCount: Number.isFinite(item.emptyContinueCount) ? item.emptyContinueCount : 0,
    stopNoticeSeq: Number.isFinite(item.stopNoticeSeq) ? item.stopNoticeSeq : 0,
    reports,
    deliverables,
    reply: typeof item.reply === 'string' ? item.reply : '',
    conclusion: typeof item.conclusion === 'string' ? item.conclusion : '',
    error: typeof item.error === 'string' ? item.error : '',
    failureType: normalizeFailureType(item.failureType),
    reportError: typeof item.reportError === 'string' ? item.reportError : '',
    lastTurnReason: item.lastTurnReason ?? null,
    verification,
    reworkHistory,
    statusHistory,
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    closedAt: Number.isFinite(item.closedAt) ? item.closedAt : null,
    takenOverAt: Number.isFinite(item.takenOverAt) ? item.takenOverAt : null,
    takenOverNote: typeof item.takenOverNote === 'string' ? item.takenOverNote : '',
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

function normalizeBunny(item) {
  if (!item || typeof item !== 'object') return null
  const sessionId = typeof item.sessionId === 'string' ? item.sessionId.trim() : ''
  if (!sessionId) return null
  const now = Date.now()
  return {
    sessionId,
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : now,
  }
}

function rawService(service) {
  if (!service || typeof service !== 'object') return service
  try {
    const original = service[CORDIS_ORIGINAL]
    if (original && typeof original === 'object') return original
  } catch {}
  return service
}

function patchOwnMethod(target, name, replacement) {
  if (!target || typeof target !== 'object') return () => {}
  const hadOwn = Object.prototype.hasOwnProperty.call(target, name)
  const ownDesc = hadOwn ? Object.getOwnPropertyDescriptor(target, name) : undefined
  try {
    target[name] = replacement
  } catch (err) {
    return () => {}
  }
  return () => {
    try {
      if (hadOwn && ownDesc) Object.defineProperty(target, name, ownDesc)
      else delete target[name]
    } catch {}
  }
}

function normalizeModelSelection(value) {
  if (!value || typeof value !== 'object') return null
  const provider = typeof value.provider === 'string' ? value.provider.trim() : ''
  const model = typeof value.model === 'string' ? value.model.trim() : ''
  if (!provider || !model) return null
  const rawEffort = value.reasoningEffort
  const reasoningEffort = rawEffort === undefined || rawEffort === null ? '' : String(rawEffort).trim()
  return { provider, model, reasoningEffort }
}

function normalizeModelSettings(value) {
  if (!value || typeof value !== 'object') return { main: null, task: null }
  return {
    main: normalizeModelSelection(value.main),
    task: normalizeModelSelection(value.task),
  }
}

function normalizeTaskSessionModels(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [key, raw] of Object.entries(value)) {
    const sessionId = String(key || '').trim()
    const selection = normalizeModelSelection(raw)
    if (sessionId && selection) out[sessionId] = selection
  }
  return out
}

function toAgentSelection(selection) {
  const out = { provider: selection.provider, model: selection.model }
  if (selection.reasoningEffort) out.reasoningEffort = selection.reasoningEffort
  return out
}

function sameSelection(left, right) {
  if (!left || !right) return left === right
  return left.provider === right.provider
    && left.model === right.model
    && (left.reasoningEffort || '') === (right.reasoningEffort || '')
}

function normalizeDelivery(item) {
  if (!item || typeof item !== 'object') return null
  const key = typeof item.key === 'string' ? item.key : ''
  if (!key) return null
  return {
    key,
    kind: pickString(item.kind, 'task_report'),
    coordinatorId: String(item.coordinatorId ?? ''),
    taskId: typeof item.taskId === 'string' ? item.taskId : '',
    round: Number.isFinite(item.round) ? item.round : 0,
    reportIndex: Number.isFinite(item.reportIndex) ? item.reportIndex : -1,
    reviewId: typeof item.reviewId === 'string' ? item.reviewId : '',
    reminderId: typeof item.reminderId === 'string' ? item.reminderId : '',
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
    text: typeof item.text === 'string' ? item.text : '',
    queuedWhileBusy: item.queuedWhileBusy === true,
    attemptedAt: Number.isFinite(item.attemptedAt) ? item.attemptedAt : 0,
    attempts: Number.isFinite(item.attempts) ? item.attempts : 0,
    lastError: typeof item.lastError === 'string' ? item.lastError : '',
  }
}

export function apply(ctx, config = {}) {
  const service = new DispatchService(ctx, config)
  ctx.provide('dispatch', service)
  ctx.effect(() => () => service.dispose(), 'dsh-plugin-dispatch: runtime')

  ctx.inject(['agentPresets'], (scope) => {
    scope.effect(() => service.guardAgentPresets(scope.agentPresets), 'dsh-plugin-dispatch: preset guards')
  })
  ctx.inject(['sessionController'], (scope) => {
    scope.effect(() => service.guardSessionController(scope.sessionController), 'dsh-plugin-dispatch: session guards')
  })
  ctx.inject(['agentDefaultModel'], (scope) => {
    scope.effect(() => service.guardAgentDefaultModel(scope.agentDefaultModel), 'dsh-plugin-dispatch: default model guard')
  })

  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/api/dsh-plugin-dispatch/bunny',
      handler: (req, res) => service.handleHttp(req, res),
    }), 'dsh-plugin-dispatch: /api/dsh-plugin-dispatch/bunny')
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/api/dsh-plugin-dispatch/bunny-settings',
      handler: (req, res) => service.handleHttp(req, res),
    }), 'dsh-plugin-dispatch: /api/dsh-plugin-dispatch/bunny-settings')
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
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/api/dsh-plugin-dispatch/actions',
      auth: 'required',
      handler: (req, res) => service.handleHttp(req, res),
    }), 'dsh-plugin-dispatch: /api/dsh-plugin-dispatch/actions')
  })

  ctx.on('agent/created', ({ agent } = {}) => {
    if (agent?.id !== undefined) service.handleAgentCreated(String(agent.id))
  })
  ctx.on('agent/status', ({ agent, status } = {}) => {
    if (agent?.id !== undefined && status === 'idle') service.handleAgentIdle(String(agent.id))
  })
  ctx.on('agent/disposed', ({ agent } = {}) => {
    if (agent?.id !== undefined) service.handleAgentDisposed(String(agent.id))
  })
}

class DispatchService {
  constructor(ctx, config) {
    this.ctx = ctx
    const stateFile = pickString(config.stateFile, defaultStateFile())
    const taskProvider = pickString(config.taskProvider, 'deepseek-official')
    const taskModel = pickString(config.taskModel, 'deepseek-flash')
    const taskEffort = config.taskReasoningEffort === undefined
      ? 'max'
      : (config.taskReasoningEffort === null || config.taskReasoningEffort === '' ? '' : String(config.taskReasoningEffort))
    const reviewProvider = pickString(config.reviewProvider, taskProvider)
    const reviewModel = pickString(config.reviewModel, taskModel)
    const reviewEffort = config.reviewReasoningEffort === undefined
      ? taskEffort
      : (config.reviewReasoningEffort === null || config.reviewReasoningEffort === '' ? '' : String(config.reviewReasoningEffort))
    this.config = {
      coordinatorPreset: pickString(config.coordinatorPreset, 'coordinator'),
      taskPreset: pickString(config.taskPreset, 'standard'),
      taskProvider,
      taskModel,
      taskReasoningEffort: taskEffort,
      reviewPreset: pickString(config.reviewPreset, 'reviewer'),
      reviewProvider,
      reviewModel,
      reviewReasoningEffort: reviewEffort,
      maxTasksPerCoordinator: pickNumber(config.maxTasksPerCoordinator, 20),
      maxConcurrentTasks: pickNumber(config.maxConcurrentTasks, 2),
      maxRetries: pickNumber(config.maxRetries, 2),
      maxReworks: pickNumber(config.maxReworks, 2),
      reportMaxChars: pickNumber(config.reportMaxChars, 8000),
      taskTimeoutMs: pickNumber(config.taskTimeoutMs, 90 * 60 * 1000),
      taskInactivityTimeoutMs: pickNumber(config.taskInactivityTimeoutMs, 15 * 60 * 1000),
      maxEmptyContinues: pickNumber(config.maxEmptyContinues, 2),
      reviewTimeoutMs: pickNumber(config.reviewTimeoutMs, 5 * 60 * 1000),
      deliveryRetryMs: pickNumber(config.deliveryRetryMs, 300),
      stateFile,
      legacyStateFile: pickString(config.legacyStateFile, path.join(path.dirname(stateFile), 'tasks.json')),
      spacesDir: pickString(config.spacesDir, path.join(path.dirname(stateFile), 'spaces')),
      activityLimit: pickNumber(config.activityLimit, 500),
      maxDeliverablesPerTask: pickNumber(config.maxDeliverablesPerTask, 50),
      reportFileMaxBytes: pickNumber(config.reportFileMaxBytes, 512 * 1024),
      minReminderIntervalMs: pickNumber(config.minReminderIntervalMs, 1000),
      maxRemindersPerCoordinator: pickNumber(config.maxRemindersPerCoordinator, 100),
      bunnyWorkspaceId: pickString(config.bunnyWorkspaceId, ''),
    }
    this.defaultModels = {
      task: { provider: taskProvider, model: taskModel, reasoningEffort: taskEffort },
      review: { provider: reviewProvider, model: reviewModel, reasoningEffort: reviewEffort },
    }
    this.modelSettings = { main: null, task: null }
    /** Per-task-session model overrides; absent means the session follows modelSettings.task. */
    this.taskSessionModels = new Map()
    this.sessionControllerRaw = null
    this.suppressDefaultModelSave = 0
    this.internalMainModelSelect = false
    this.tasks = new Map()
    this.spaces = new Map()
    /** Memory ledger (corrections, constraints, open questions). */
    this.memories = new Map()
    /** Persisted reminders and periodic tasks. */
    this.reminders = new Map()
    /** reminderId -> timer for the next due time in this process. */
    this.reminderTimers = new Map()
    /** Newest-first activity feed persisted alongside state. */
    this.activity = []
    /** taskId -> { agent, handle } for live task sessions in this process. */
    this.runtime = new Map()
    /** reviewId -> { agent, handle, taskId } for live review sessions. */
    this.reviewRuntime = new Map()
    /** Persistent pending deliveries (not yet delivered to a coordinator). */
    this.pendingDeliveries = []
    /** Delivery keys already sent; used for dedupe across queue reconciliation. */
    this.deliveredKeys = new Set()
    /** The single global Bunny main conversation. */
    this.bunny = null
    /** In-flight bunny_ensure creation promise. */
    this.bunnyCreating = null
    this.starting = new Set()
    this.pumping = false
    this.pumpAgain = false
    this.pumpTimer = null
    this.deliveryTimer = null
    this.startupTimer = null
    this.flushingCoordinators = new Set()
    this.disposed = false
    this.loadState()
    this.scheduleStartupRecovery(500)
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

  getService(name) {
    try {
      if (typeof this.ctx.get === 'function') {
        const found = this.ctx.get(name)
        if (found) return found
      }
    } catch {}
    try {
      return this.ctx[name]
    } catch {
      return undefined
    }
  }

  taskModelLabel() {
    const { taskProvider, taskModel, taskReasoningEffort } = this.config
    return `${taskProvider}/${taskModel}${taskReasoningEffort ? ` (effort=${taskReasoningEffort})` : ''}`
  }

  reviewModelLabel() {
    const { reviewProvider, reviewModel, reviewReasoningEffort } = this.config
    return `${reviewProvider}/${reviewModel}${reviewReasoningEffort ? ` (effort=${reviewReasoningEffort})` : ''}`
  }

  // ---------------------------------------------------------------------------
  // Bunny model settings (assistant model + task model)
  // ---------------------------------------------------------------------------

  currentTaskSelection() {
    const { taskProvider, taskModel, taskReasoningEffort } = this.config
    return {
      provider: taskProvider,
      model: taskModel,
      reasoningEffort: taskReasoningEffort || '',
    }
  }

  currentReviewSelection() {
    const { reviewProvider, reviewModel, reviewReasoningEffort } = this.config
    return {
      provider: reviewProvider,
      model: reviewModel,
      reasoningEffort: reviewReasoningEffort || '',
    }
  }

  applyTaskModelConfig() {
    const task = this.modelSettings.task || this.defaultModels.task
    const review = this.modelSettings.task || this.defaultModels.review
    this.config.taskProvider = task.provider
    this.config.taskModel = task.model
    this.config.taskReasoningEffort = task.reasoningEffort || ''
    this.config.reviewProvider = review.provider
    this.config.reviewModel = review.model
    this.config.reviewReasoningEffort = review.reasoningEffort || ''
  }

  defaultModelSelection() {
    const defaults = this.getService('agentDefaultModel')
    if (!defaults || typeof defaults.currentSelection !== 'function') return null
    try {
      return normalizeModelSelection(defaults.currentSelection())
    } catch {
      return null
    }
  }

  effectiveMainSelection() {
    const bunnyId = this.bunny?.sessionId
    if (bunnyId) {
      try {
        const agent = this.ctx.agents.get(bunnyId)
        if (agent && agent.model && typeof agent.model.current === 'function') {
          const current = normalizeModelSelection(agent.model.current())
          if (current) return current
        }
      } catch {}
    }
    if (this.modelSettings.main) return { ...this.modelSettings.main }
    return this.defaultModelSelection()
  }

  async validateModelSelection(selection, label = '模型') {
    const normalized = normalizeModelSelection(selection)
    if (!normalized) throw new Error(`${label}必须选择有效的 provider 与模型`)
    const llm = this.getService('llm')
    if (!llm) throw new Error('当前宿主未提供 LLM 服务，无法校验模型')
    try {
      if (typeof llm.isModelInCatalog === 'function') {
        const available = await llm.isModelInCatalog(normalized.provider, normalized.model)
        if (!available) throw new Error(`模型不可用：${normalized.provider}/${normalized.model}`)
      }
    } catch (err) {
      const message = String(err?.message || err)
      if (message.startsWith('模型不可用')) throw err
      throw new Error(`${label}不可用：${message}`)
    }
    try {
      if (typeof llm.resolveCallConfig === 'function') {
        await llm.resolveCallConfig(toAgentSelection(normalized))
      }
    } catch (err) {
      throw new Error(`${label}配置无效：${err?.message || err}`)
    }
    return normalized
  }

  async buildModelCatalog() {
    const controller = this.getService('modelController')
    if (controller && typeof controller.catalog === 'function') {
      try {
        const catalog = await controller.catalog()
        if (catalog && Array.isArray(catalog.groups)) return catalog
      } catch (err) {
        this.warn('modelController.catalog failed, falling back:', err?.message || err)
      }
    }
    const llm = this.getService('llm')
    const defaultSelection = this.defaultModelSelection()
    const groups = []
    const failures = []
    if (llm && typeof llm.listProviders === 'function') {
      const providers = llm.listProviders()
      for (const provider of Array.isArray(providers) ? providers : []) {
        try {
          const models = await llm.listModels(provider.id)
          const entries = []
          for (const model of Array.isArray(models) ? models : []) {
            let reasoning
            try {
              const resolved = typeof llm.resolveModelInfo === 'function'
                ? await llm.resolveModelInfo(provider.id, model.id)
                : null
              if (resolved && resolved.reasoning) {
                const defaultEffort = resolved.reasoning.defaultEffort
                reasoning = {
                  efforts: (resolved.reasoning.efforts || []).map((effort) => ({
                    id: effort.id,
                    name: effort.name,
                    ...(effort.description === undefined ? {} : { description: effort.description }),
                  })),
                  ...(defaultEffort === undefined || defaultEffort === null || String(defaultEffort) === ''
                    ? {}
                    : { defaultEffort }),
                }
              }
            } catch {}
            entries.push({
              id: model.id,
              name: model.name,
              ...(model.description === undefined ? {} : { description: model.description }),
              ...(reasoning === undefined ? {} : { reasoning }),
              ...(model.badge === undefined ? {} : { badge: model.badge }),
            })
          }
          if (entries.length > 0) groups.push({ id: provider.id, name: provider.name, models: entries })
        } catch (err) {
          failures.push({ id: provider.id, name: provider.name, message: String(err?.message || err) })
        }
      }
    }
    return {
      default: defaultSelection
        ? toAgentSelection(defaultSelection)
        : { provider: this.config.taskProvider, model: this.config.taskModel },
      routableProviders: groups.map((group) => group.id),
      groups,
      failures,
    }
  }

  async resolveBunnySessionSelection() {
    const bunnyId = this.bunny && this.bunny.sessionId
    if (!bunnyId) return null
    try {
      const live = this.ctx.agents.get(bunnyId)
      if (live && live.model && typeof live.model.current === 'function') {
        const current = normalizeModelSelection(live.model.current())
        if (current) return current
      }
      const controller = this.sessionControllerRaw || rawService(this.getService('sessionController'))
      if (controller && typeof controller.resolveAgent === 'function') {
        const result = await controller.resolveAgent(bunnyId)
        const agent = result && result.agent ? result.agent : null
        if (agent && agent.model && typeof agent.model.current === 'function') {
          const current = normalizeModelSelection(agent.model.current())
          if (current) return current
        }
      }
    } catch {}
    return null
  }

  async bunnySettingsSnapshot() {
    const catalog = await this.buildModelCatalog()
    const task = this.currentTaskSelection()
    const sessionMain = await this.resolveBunnySessionSelection()
    const main = sessionMain
      || this.effectiveMainSelection()
      || (catalog && catalog.default ? normalizeModelSelection(catalog.default) : null)
    return {
      bunnySessionId: this.bunny?.sessionId ?? null,
      main: {
        saved: this.modelSettings.main ? { ...this.modelSettings.main } : null,
        effective: main || { ...task },
      },
      task: {
        saved: this.modelSettings.task ? { ...this.modelSettings.task } : null,
        effective: { ...task },
        default: { ...this.defaultModels.task },
      },
      taskSessions: Object.fromEntries([...this.tasks.values()]
        .filter((record) => record && record.taskSessionId)
        .map((record) => [String(record.taskSessionId), { taskId: record.id, title: record.title, status: record.status }])),
      taskSessionModels: Object.fromEntries([...this.taskSessionModels.entries()]
        .map(([sessionId, selection]) => [sessionId, { ...selection }])),
      catalog,
    }
  }

  updateTaskRecordsForModel(selection) {
    let changed = false
    const now = Date.now()
    const provider = selection.provider
    const model = selection.model
    const effort = selection.reasoningEffort || ''
    const modelLabel = `${provider}/${model}`
    for (const record of this.tasks.values()) {
      if (!['queued', 'running', 'verifying', 'stopped'].includes(record.status)) continue
      if (record.taskSessionId && this.taskSessionModels.has(String(record.taskSessionId))) continue
      if (record.provider === provider
        && record.modelName === model
        && record.reasoningEffort === effort
        && record.model === modelLabel) continue
      record.provider = provider
      record.modelName = model
      record.model = modelLabel
      record.reasoningEffort = effort
      record.updatedAt = now
      changed = true
    }
    return changed
  }

  applyModelSelectionToAgent(agent, selection) {
    if (!agent || !agent.model || typeof agent.model.select !== 'function') return false
    const desired = toAgentSelection(selection)
    try {
      const current = typeof agent.model.current === 'function' ? agent.model.current() : undefined
      const currentEffort = current && current.reasoningEffort !== undefined && current.reasoningEffort !== null
        ? String(current.reasoningEffort)
        : ''
      if (current
        && current.provider === desired.provider
        && current.model === desired.model
        && currentEffort === (selection.reasoningEffort || '')) return false
      agent.model.select(desired)
      return true
    } catch (err) {
      this.warn('apply model selection to agent failed:', err?.message || err)
      return false
    }
  }

  applyModelSelectionToLiveTaskAgents(selection) {
    for (const [taskId, runtime] of this.runtime.entries()) {
      const agent = runtime && runtime.agent
      if (!agent) continue
      const record = this.tasks.get(taskId)
      const sessionId = record && record.taskSessionId ? String(record.taskSessionId) : (agent && agent.id ? String(agent.id) : '')
      if (sessionId && this.taskSessionModels.has(sessionId)) continue
      if (this.applyModelSelectionToAgent(agent, selection)) {
        this.log(`task ${taskId} live session model switched -> ${selection.provider}/${selection.model}`)
      }
    }
    for (const [reviewId, entry] of this.reviewRuntime.entries()) {
      if (!entry || !entry.agent) continue
      if (this.applyModelSelectionToAgent(entry.agent, this.currentReviewSelection())) {
        this.log(`review ${reviewId} live session model switched -> ${this.config.reviewProvider}/${this.config.reviewModel}`)
      }
      const task = this.tasks.get(entry.taskId)
      const review = task && task.verification ? task.verification.review : null
      if (review && review.reviewId === reviewId && review.status === 'running') {
        review.model = this.reviewModelLabel()
      }
    }
  }

  applyTaskModelSettings() {
    this.applyTaskModelConfig()
    const task = this.currentTaskSelection()
    const updated = this.updateTaskRecordsForModel(task)
    this.applyModelSelectionToLiveTaskAgents(task)
    return updated
  }

  async setBunnyMainModelByUser(body) {
    const selection = await this.validateModelSelection({
      provider: body && body.provider,
      model: body && body.model,
      reasoningEffort: body && body.reasoningEffort,
    }, 'Bunny 助手模型')
    const bunnyId = this.bunny && this.bunny.sessionId
    if (bunnyId) {
      const exists = await this.bunnySessionExists(bunnyId).catch(() => false)
      if (exists) {
        const controller = this.sessionControllerRaw || rawService(this.getService('sessionController'))
        if (controller && typeof controller.selectModel === 'function') {
          const previousFlag = this.internalMainModelSelect
          this.internalMainModelSelect = true
          try {
            await controller.selectModel({ sessionId: bunnyId, ...toAgentSelection(selection) })
          } finally {
            this.internalMainModelSelect = previousFlag
          }
        } else {
          const result = controller && typeof controller.resolveAgent === 'function'
            ? await controller.resolveAgent(bunnyId)
            : null
          const agent = result && result.agent
            ? result.agent
            : (this.ctx.agents && typeof this.ctx.agents.get === 'function' ? this.ctx.agents.get(bunnyId) : null)
          if (!agent) throw new Error('Bunny 主对话当前不在线，无法应用助手模型')
          this.applyModelSelectionToAgent(agent, selection)
        }
      } else {
        this.bunny = null
      }
    }
    this.modelSettings.main = selection
    this.persist()
    this.log(`Bunny main model set: ${selection.provider}/${selection.model}${selection.reasoningEffort ? ` effort=${selection.reasoningEffort}` : ''}`)
    return {
      main: {
        saved: { ...selection },
        effective: { ...selection },
      },
    }
  }

  async setBunnyTaskModelByUser(body) {
    const selection = await this.validateModelSelection({
      provider: body && body.provider,
      model: body && body.model,
      reasoningEffort: body && body.reasoningEffort,
    }, '任务模型')
    this.modelSettings.task = selection
    this.applyTaskModelSettings()
    this.persist()
    this.log(`Bunny task model set: ${this.taskModelLabel()}`)
    return {
      task: {
        saved: { ...selection },
        effective: { ...this.currentTaskSelection() },
        default: { ...this.defaultModels.task },
      },
    }
  }

  clearBunnyTaskModelByUser() {
    this.modelSettings.task = null
    this.applyTaskModelSettings()
    this.persist()
    this.log(`Bunny task model reset to default: ${this.taskModelLabel()}`)
    return {
      task: {
        saved: null,
        effective: { ...this.currentTaskSelection() },
        default: { ...this.defaultModels.task },
      },
    }
  }

  findTaskBySessionId(sessionId) {
    const sid = String(sessionId || '')
    if (!sid) return null
    for (const record of this.tasks.values()) {
      if (record && record.taskSessionId === sid) return record
    }
    return null
  }

  async setTaskSessionModelByUser(body) {
    const sessionId = String(body?.session_id ?? body?.sessionId ?? '').trim()
    if (!sessionId) throw new Error('缺少任务会话 ID')
    const record = this.findTaskBySessionId(sessionId)
    if (!record) throw new Error(`未找到任务会话：${sessionId}`)
    const selection = await this.validateModelSelection({
      provider: body && body.provider,
      model: body && body.model,
      reasoningEffort: body && (body.reasoningEffort !== undefined ? body.reasoningEffort : body.reasoning_effort),
    }, '任务会话模型')
    const controller = this.sessionControllerRaw || rawService(this.getService('sessionController'))
    if (controller && typeof controller.selectModel === 'function') {
      await controller.selectModel({ sessionId, ...toAgentSelection(selection) })
    } else {
      let agent = null
      try { agent = this.ctx.agents.get(sessionId) } catch {}
      if (!agent) throw new Error('任务会话当前不在线，无法设置模型')
      this.applyModelSelectionToAgent(agent, selection)
    }
    this.taskSessionModels.set(sessionId, selection)
    this.persist()
    this.log(`task session model override: ${sessionId} -> ${selection.provider}/${selection.model}${selection.reasoningEffort ? ` effort=${selection.reasoningEffort}` : ''}`)
    return {
      sessionId,
      override: { ...selection },
      effective: { ...selection },
      task: {
        saved: this.modelSettings.task ? { ...this.modelSettings.task } : null,
        effective: { ...this.currentTaskSelection() },
      },
    }
  }

  // ---------------------------------------------------------------------------
  // State loading & persistence
  // ---------------------------------------------------------------------------

  loadState() {
    let migrated = false
    const file = this.config.stateFile
    let needsSave = false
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
        for (const raw of Array.isArray(parsed?.memories) ? parsed.memories : []) {
          const memory = normalizeMemory(raw)
          if (memory) this.memories.set(memory.id, memory)
        }
        for (const raw of Array.isArray(parsed?.reminders) ? parsed.reminders : []) {
          const reminder = normalizeReminder(raw)
          if (reminder) this.reminders.set(reminder.id, reminder)
        }
        const activity = Array.isArray(parsed?.activity) ? parsed.activity : []
        for (const item of activity) {
          const entry = normalizeActivity(item)
          if (entry) this.activity.push(entry)
        }
        this.activity = this.activity.slice(0, this.config.activityLimit)
        for (const raw of Array.isArray(parsed?.pendingDeliveries) ? parsed.pendingDeliveries : []) {
          const item = normalizeDelivery(raw)
          if (!item) continue
          if (this.deliveredKeys.has(item.key)) continue
          if (this.pendingDeliveries.some((p) => p.key === item.key)) continue
          this.pendingDeliveries.push(item)
        }
        for (const key of Array.isArray(parsed?.deliveredKeys) ? parsed.deliveredKeys : []) {
          if (typeof key === 'string' && key) this.deliveredKeys.add(key)
        }
        const bunny = normalizeBunny(parsed?.bunny)
        if (bunny) this.bunny = bunny
        if (parsed?.modelSettings && typeof parsed.modelSettings === 'object') {
          this.modelSettings = normalizeModelSettings(parsed.modelSettings)
        }
        if (parsed?.taskSessionModels && typeof parsed.taskSessionModels === 'object') {
          this.taskSessionModels = new Map(Object.entries(normalizeTaskSessionModels(parsed.taskSessionModels)))
        }
        if (Number(parsed?.version) !== STATE_VERSION) needsSave = true
      } else if (fs.existsSync(this.config.legacyStateFile)) {
        // Migrate thin-version tasks.json into v3 state without mutating the old file.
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

    this.applyTaskModelConfig()
    let changed = migrated || needsSave
    if (this.modelSettings.task && this.updateTaskRecordsForModel(this.currentTaskSelection())) changed = true
    if (this.ensureTaskSpaces()) changed = true

    // Drop pending items already known delivered, then rebuild delivered keys
    // from persisted report/review flags for back-compat.
    this.pendingDeliveries = this.pendingDeliveries.filter((item) => !this.deliveredKeys.has(item.key))
    for (const task of this.tasks.values()) {
      for (const report of task.reports) {
        if (report.delivered && report.deliveryKey) this.deliveredKeys.add(report.deliveryKey)
      }
      const reviews = [task.verification?.review, ...(task.verification?.reviewHistory ?? [])]
      for (const review of reviews) {
        if (review && review.delivered && review.deliveryKey) this.deliveredKeys.add(review.deliveryKey)
      }
    }

    const now = Date.now()
    for (const record of this.tasks.values()) {
      if (record.status === 'running') {
        // The process stopped mid-run. Queue it for restart recovery; the next
        // startup step resumes the persisted session (or marks stopped explicitly).
        record.status = 'queued'
        record.queueReason = 'restart_recovery'
        record.resumeRequested = true
        record.round = record.round + 1
        record.queuedAt = now
        record.pendingPrompt = this.buildRecoveryPrompt(record)
        record.error = ''
        record.updatedAt = now
        record.statusHistory = [...(record.statusHistory ?? []), { from: 'running', to: 'queued', reason: 'restart_recovery', at: now }].slice(-50)
        this.recordActivity({
          type: 'task.recovering',
          actor: 'system',
          spaceId: record.spaceId,
          taskId: record.id,
          title: `检测到未完成任务「${record.title}」，准备重启恢复`,
          detail: `第 ${record.round} 轮 · 执行会话 ${record.taskSessionId}`,
        })
        changed = true
      } else if (record.status === 'queued') {
        if (!record.queueReason) {
          record.queueReason = 'new'
          changed = true
        }
        if (!record.pendingPrompt) {
          record.pendingPrompt = this.buildInstruction(record)
          changed = true
        }
      }
    }

    this.ensurePendingDeliveries()
    if (changed || this.pendingDeliveries.length > 0) this.persist()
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

  ensurePendingDeliveries() {
    const now = Date.now()
    for (const record of this.tasks.values()) {
      const ver = record.verification
      if (!ver) continue
      if (record.status === 'verifying' || record.status === 'stopped') {
        const latest = record.reports[record.reports.length - 1]
        if (latest && latest.round === record.round && !latest.delivered && !latest.suppressed) {
          const key = latest.deliveryKey || `report:${record.id}:${latest.round}:${record.reports.length - 1}`
          latest.deliveryKey = key
          if (!this.deliveredKeys.has(key) && !this.pendingDeliveries.some((p) => p.key === key)) {
            this.pendingDeliveries.push({
              key,
              kind: 'task_report',
              coordinatorId: record.coordinatorId,
              taskId: record.id,
              round: latest.round,
              reportIndex: record.reports.length - 1,
              reviewId: '',
              createdAt: now,
              text: this.formatReport(record, latest),
              queuedWhileBusy: false,
              attemptedAt: 0,
              attempts: 0,
              lastError: '',
            })
            latest.queued = true
          }
        }
      }
      const review = ver.review
      if (review && review.status !== 'running' && review.shouldDeliver && !review.delivered) {
        const key = review.deliveryKey || `review:${record.id}:${review.round}:${review.reviewId}`
        review.deliveryKey = key
        if (!this.deliveredKeys.has(key) && !this.pendingDeliveries.some((p) => p.key === key)) {
          this.pendingDeliveries.push({
            key,
            kind: 'review_result',
            coordinatorId: record.coordinatorId,
            taskId: record.id,
            round: review.round,
            reportIndex: -1,
            reviewId: review.reviewId,
            createdAt: now,
            text: this.formatReviewReport(record, review),
            queuedWhileBusy: false,
            attemptedAt: 0,
            attempts: 0,
            lastError: '',
          })
        }
      }
    }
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

  serializableMemory(memory) {
    return {
      id: memory.id,
      type: memory.type,
      text: memory.text,
      note: memory.note,
      spaceId: memory.spaceId,
      status: memory.status,
      createdAt: memory.createdAt,
      updatedAt: memory.updatedAt,
      closedAt: memory.closedAt,
      closedNote: memory.closedNote,
    }
  }

  serializableReminder(reminder) {
    return {
      id: reminder.id,
      kind: reminder.kind,
      title: reminder.title,
      prompt: reminder.prompt,
      coordinatorId: reminder.coordinatorId,
      spaceId: reminder.spaceId,
      dueAt: reminder.dueAt,
      intervalMs: reminder.intervalMs,
      nextRunAt: reminder.nextRunAt,
      status: reminder.status,
      lastFiredAt: reminder.lastFiredAt,
      fireCount: reminder.fireCount,
      lastDeliveryKey: reminder.lastDeliveryKey,
      lastDeliveredAt: reminder.lastDeliveredAt,
      deliveryCount: reminder.deliveryCount,
      createdAt: reminder.createdAt,
      updatedAt: reminder.updatedAt,
      cancelledAt: reminder.cancelledAt,
      cancelReason: reminder.cancelReason,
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
      reportPath: record.reportPath,
      checks: (record.checks ?? []).map((c) => ({ ...c })),
      cwd: record.cwd,
      coordinatorId: record.coordinatorId,
      taskSessionId: record.taskSessionId,
      status: record.status,
      stopReason: record.stopReason,
      queueReason: record.queueReason,
      queuedAt: record.queuedAt,
      provider: record.provider,
      modelName: record.modelName,
      model: record.model,
      reasoningEffort: record.reasoningEffort,
      preset: record.preset,
      round: record.round,
      retryCount: record.retryCount,
      reworkCount: record.reworkCount,
      resumeCount: record.resumeCount,
      emptyContinueCount: record.emptyContinueCount ?? 0,
      maxEmptyContinues: this.config.maxEmptyContinues,
      maxRetries: this.config.maxRetries,
      maxReworks: this.config.maxReworks,
      failureType: normalizeFailureType(record.failureType),
      reports: record.reports.map((report) => ({
        ...report,
        ...(report.file ? { file: { ...report.file } } : {}),
      })),
      deliverables: (record.deliverables ?? []).map((entry) => ({ ...entry })),
      reply: record.reply,
      conclusion: record.conclusion,
      error: record.error,
      reportError: record.reportError,
      lastTurnReason: record.lastTurnReason,
      verification: JSON.parse(JSON.stringify(record.verification ?? emptyVerification())),
      reworkHistory: (record.reworkHistory ?? []).map((entry) => ({ ...entry, issues: [...(entry.issues ?? [])] })),
      statusHistory: (record.statusHistory ?? []).slice(-50).map((entry) => ({ ...entry })),
      pendingPrompt: record.pendingPrompt,
      resumeRequested: record.resumeRequested === true,
      stopNoticeSeq: record.stopNoticeSeq ?? 0,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      closedAt: record.closedAt,
      takenOverAt: record.takenOverAt,
      takenOverNote: record.takenOverNote,
    }
  }

  persist() {
    try {
      const file = this.config.stateFile
      const tasks = [...this.tasks.values()].map((record) => this.serializable(record))
      const spaces = [...this.spaces.values()].map((space) => this.serializableSpace(space))
      const delivered = [...this.deliveredKeys].slice(-2000)
      // Keep memory aligned with the persisted cap.
      this.deliveredKeys = new Set(delivered)
      atomicWrite(file, JSON.stringify({
        version: STATE_VERSION,
        savedAt: Date.now(),
        spaces,
        tasks,
        memories: [...this.memories.values()].map((memory) => this.serializableMemory(memory)),
        reminders: [...this.reminders.values()].map((reminder) => this.serializableReminder(reminder)),
        activity: this.activity.slice(0, this.config.activityLimit),
        pendingDeliveries: this.pendingDeliveries.map((item) => ({ ...item })),
        deliveredKeys: delivered,
        bunny: this.bunny
          ? { sessionId: this.bunny.sessionId, createdAt: this.bunny.createdAt, updatedAt: this.bunny.updatedAt }
          : null,
        modelSettings: {
          main: this.modelSettings.main ? { ...this.modelSettings.main } : null,
          task: this.modelSettings.task ? { ...this.modelSettings.task } : null,
        },
        ...(this.taskSessionModels.size > 0 ? {
          taskSessionModels: Object.fromEntries([...this.taskSessionModels.entries()].map(([sessionId, selection]) => [sessionId, { ...selection }])),
        } : {}),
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
    return this.createSpaceRecord(args, 'coordinator')
  }

  createSpaceByUser(args) {
    return this.createSpaceRecord(args, 'user')
  }

  createSpaceRecord(args, actor = 'coordinator') {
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
      actor,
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
    return this.updateSpaceRecord(args, 'coordinator')
  }

  updateSpaceByUser(args) {
    return this.updateSpaceRecord(args, 'user')
  }

  updateSpaceRecord(args, actor = 'coordinator') {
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
      actor,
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
        const c = counts.get(space.id) ?? { total: 0, running: 0, awaiting: 0, queued: 0 }
        return {
          space_id: space.id,
          name: space.name,
          goal: space.goal,
          project: space.project,
          task_count: c.total,
          running_count: c.running,
          awaiting_count: c.awaiting,
          queued_count: c.queued,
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
    return this.writeSpaceContextRecord(args, 'coordinator')
  }

  writeSpaceContextByUser(args) {
    return this.writeSpaceContextRecord(args, 'user')
  }

  writeSpaceContextRecord(args, actor = 'coordinator') {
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
      actor,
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
  // Global Bunny main conversation & guards
  // ---------------------------------------------------------------------------

  bunnySnapshot() {
    return {
      bunny: this.bunny
        ? { sessionId: this.bunny.sessionId, createdAt: this.bunny.createdAt, updatedAt: this.bunny.updatedAt }
        : null,
      sessionId: this.bunny?.sessionId ?? null,
    }
  }

  async bunnySessionExists(sessionId) {
    if (!sessionId) return false
    try {
      if (this.ctx.agents.get(sessionId)) return true
    } catch {}
    try {
      const sessions = this.getService('sessions')
      if (sessions && typeof sessions.get === 'function' && sessions.get(sessionId)) return true
    } catch {}
    const query = this.getService('sessionQuery')
    if (query && typeof query.observeSession === 'function') {
      try {
        const observation = await query.observeSession(sessionId)
        try {
          if (observation && typeof observation[Symbol.dispose] === 'function') observation[Symbol.dispose]()
          else if (observation && typeof observation.dispose === 'function') observation.dispose()
        } catch {}
        return true
      } catch {
        return false
      }
    }
    return false
  }

  pickBunnyWorkspace() {
    const registry = this.getService('workspaceRegistry')
    if (!registry || typeof registry.list !== 'function') return null
    let workspaces = []
    try {
      workspaces = registry.list()
    } catch {
      return null
    }
    if (!Array.isArray(workspaces) || workspaces.length === 0) return null
    if (this.config.bunnyWorkspaceId) {
      const preferred = workspaces.find((workspace) => String(workspace.id) === this.config.bunnyWorkspaceId)
      if (preferred) return preferred
    }
    const cwd = process.cwd()
    const matching = workspaces.find((workspace) => workspace.path === cwd)
    if (matching) return matching
    return workspaces[0]
  }

  bunnyAgentOptions() {
    const saved = this.modelSettings.main
    if (saved) {
      return {
        provider: saved.provider,
        model: saved.model,
        ...(saved.reasoningEffort ? { reasoningEffort: saved.reasoningEffort } : {}),
      }
    }
    const defaults = this.getService('agentDefaultModel')
    if (!defaults || typeof defaults.currentSelection !== 'function') return {}
    return {
      get provider() { return defaults.currentSelection().provider },
      get model() { return defaults.currentSelection().model },
      get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
    }
  }

  async createBunnySession() {
    const presetId = await this.resolvePresetOrThrow(this.config.coordinatorPreset, '主控')
    const workspace = this.pickBunnyWorkspace()
    let cwd = workspace?.path || process.cwd()
    try {
      fs.mkdirSync(cwd, { recursive: true })
      cwd = fs.realpathSync(cwd)
    } catch {}
    const sessionId = `session-${randomUUID()}`
    let handle
    try {
      handle = await this.ctx.agents.create({
        sessionId,
        meta: { cwd, agentPreset: presetId },
        agentOptions: this.bunnyAgentOptions(),
        setup: async (agentCtx) => this.mountPreset(agentCtx, presetId),
      })
    } catch (err) {
      throw new Error(`创建 Bunny 主对话失败：${err?.message || err}`)
    }
    if (workspace && typeof workspace.attachSession === 'function') {
      try {
        await workspace.attachSession(sessionId)
      } catch (err) {
        this.warn(`attach Bunny session to workspace failed:`, err?.message || err)
      }
    }
    const title = this.getService('sessionTitle')
    if (title && typeof title.rename === 'function') {
      try {
        title.rename(handle.agent.session, 'Bunny')
      } catch (err) {
        this.warn(`rename Bunny session failed:`, err?.message || err)
      }
    }
    const now = Date.now()
    this.bunny = { sessionId, createdAt: now, updatedAt: now }
    this.persist()
    this.log(`Bunny main conversation created: ${sessionId} (cwd=${cwd})`)
    return { sessionId, created: true, cwd, workspaceId: workspace?.id ?? null }
  }

  bunnyEnsure() {
    if (this.bunny?.sessionId) {
      const existingId = this.bunny.sessionId
      return this.bunnySessionExists(existingId).then((exists) => {
        if (exists) {
          this.bunny.updatedAt = Date.now()
          this.persist()
          return { sessionId: existingId, created: false }
        }
        this.bunny = null
        return this.startBunnyCreate()
      })
    }
    return this.startBunnyCreate()
  }

  startBunnyCreate() {
    if (!this.bunnyCreating) {
      this.bunnyCreating = this.createBunnySession().finally(() => {
        this.bunnyCreating = null
      })
    }
    return this.bunnyCreating
  }

  guardAgentPresets(service) {
    const raw = rawService(service)
    if (!raw || typeof raw !== 'object' || raw.__dispatchGuarded) return () => {}
    raw.__dispatchGuarded = true
    const coordinatorPreset = this.config.coordinatorPreset
    const reviewPreset = this.config.reviewPreset
    const cleanups = []
    const originalList = raw.remoteExportList
    if (typeof originalList === 'function') {
      cleanups.push(patchOwnMethod(raw, 'remoteExportList', async (...args) => {
        const roster = await originalList.apply(raw, args)
        // The coordinator and read-only reviewer presets are internal to the
        // dispatch workflow: coordinator is reserved for the single Bunny
        // conversation, and reviewer is only spawned by independent review
        // sessions. Keep them out of the user-facing mode roster while the
        // registry still resolves/mounts them by id.
        const presets = Array.isArray(roster?.presets)
          ? roster.presets.filter((row) => row && row.id !== coordinatorPreset && row.id !== reviewPreset)
          : []
        return { ...roster, presets }
      }))
    }
    const originalSelect = raw.select
    if (typeof originalSelect === 'function') {
      cleanups.push(patchOwnMethod(raw, 'select', async (agent, presetId, ...rest) => {
        if (presetId === coordinatorPreset) {
          throw new Error('「主控模式」仅用于全局唯一的 Bunny 主对话，不能用于其他会话')
        }
        const bunnyId = this.bunny?.sessionId
        if (bunnyId && agent && String(agent.id) === bunnyId) {
          throw new Error('Bunny 主对话必须保持主控预设，不能切换到其他模式')
        }
        return originalSelect.call(raw, agent, presetId, ...rest)
      }))
    }
    return () => {
      raw.__dispatchGuarded = false
      for (const cleanup of cleanups) {
        try { cleanup() } catch {}
      }
    }
  }

  guardSessionController(service) {
    const raw = rawService(service)
    if (!raw || typeof raw !== 'object' || raw.__dispatchGuarded) return () => {}
    raw.__dispatchGuarded = true
    this.sessionControllerRaw = raw
    const coordinatorPreset = this.config.coordinatorPreset
    const cleanups = []
    const originalCreate = raw.create
    if (typeof originalCreate === 'function') {
      cleanups.push(patchOwnMethod(raw, 'create', async (request, ...rest) => {
        if (!request || typeof request !== 'object') return originalCreate.call(raw, request, ...rest)
        if (request.agentPreset === coordinatorPreset) {
          throw new Error('不能新建第二个主控模式会话；请通过左栏「Bunny」入口进入全局唯一的 Bunny 主对话')
        }
        const bunnyId = this.bunny?.sessionId
        if (bunnyId && request.sessionId === bunnyId) {
          const next = { ...request }
          delete next.sessionId
          return originalCreate.call(raw, next, ...rest)
        }
        return originalCreate.call(raw, request, ...rest)
      }))
    }
    const originalSelectModel = raw.selectModel
    if (typeof originalSelectModel === 'function') {
      cleanups.push(patchOwnMethod(raw, 'selectModel', async (request, ...rest) => {
        const sessionId = request && typeof request === 'object' && request.sessionId !== undefined
          ? String(request.sessionId)
          : ''
        const bunnyId = this.bunny?.sessionId
        if (bunnyId && sessionId === bunnyId && !this.internalMainModelSelect) {
          throw new Error('Bunny 助手模型请在「Bunny 设置」中修改，主对话输入框不再提供模型选择')
        }
        if (sessionId && this.findTaskBySessionId(sessionId)) {
          // A task-session model selection is local to that session: never let the
          // host's default-model persistence rewrite the global dsh default.
          this.suppressDefaultModelSave += 1
          let result
          try {
            result = await originalSelectModel.call(raw, request, ...rest)
          } finally {
            this.suppressDefaultModelSave = Math.max(0, this.suppressDefaultModelSave - 1)
          }
          try {
            const selected = result && result.selected ? normalizeModelSelection(result.selected) : null
            if (selected) {
              this.taskSessionModels.set(sessionId, selected)
              this.persist()
              this.log(`task session model override: ${sessionId} -> ${selected.provider}/${selected.model}${selected.reasoningEffort ? ` effort=${selected.reasoningEffort}` : ''}`)
            }
          } catch (err) {
            this.warn('persist task session model override failed:', err?.message || err)
          }
          return result
        }
        const result = await originalSelectModel.call(raw, request, ...rest)
        try {
          if (bunnyId && sessionId === bunnyId) {
            const selection = normalizeModelSelection({
              provider: request.provider,
              model: request.model,
              reasoningEffort: request.reasoningEffort,
            })
            if (selection && !sameSelection(this.modelSettings.main, selection)) {
              this.modelSettings.main = selection
              this.persist()
              this.log(`Bunny main model synced from session selectModel: ${selection.provider}/${selection.model}${selection.reasoningEffort ? ` effort=${selection.reasoningEffort}` : ''}`)
            }
          }
        } catch (err) {
          this.warn('persist Bunny main model from session selection failed:', err?.message || err)
        }
        return result
      }))
    }
    return () => {
      raw.__dispatchGuarded = false
      if (this.sessionControllerRaw === raw) this.sessionControllerRaw = null
      for (const cleanup of cleanups) {
        try { cleanup() } catch {}
      }
    }
  }

  guardAgentDefaultModel(service) {
    const raw = rawService(service)
    if (!raw || typeof raw !== 'object' || raw.__dispatchDefaultModelGuarded) return () => {}
    const original = raw.saveSelection
    if (typeof original !== 'function') return () => {}
    raw.__dispatchDefaultModelGuarded = true
    const self = this
    const cleanup = patchOwnMethod(raw, 'saveSelection', function (next, ...rest) {
      if (self.suppressDefaultModelSave > 0) return Promise.resolve()
      return original.apply(raw, [next, ...rest])
    })
    return () => {
      raw.__dispatchDefaultModelGuarded = false
      try { cleanup() } catch {}
    }
  }

  // ---------------------------------------------------------------------------
  // Coordinator validation
  // ---------------------------------------------------------------------------

  requireCoordinator(agent) {
    if (!agent) throw new Error('调度工具只能由 Bunny 主对话调用')
    const bunnyId = this.bunny?.sessionId
    if (!bunnyId || String(agent.id) !== bunnyId) {
      throw new Error('调度工具仅限全局唯一的 Bunny 主对话使用；请点击左栏「Bunny」入口进入主对话')
    }
    return agent
  }

  // ---------------------------------------------------------------------------
  // State machine helpers
  // ---------------------------------------------------------------------------

  setStatus(record, next, { reason = '', actor = 'system' } = {}) {
    const from = record.status
    if (from === next) return
    const allowed = TASK_TRANSITIONS[from]
    if (!allowed || !allowed.has(next)) {
      throw new Error(`非法任务状态迁移：${from} -> ${next}（任务 ${record.id}）`)
    }
    const now = Date.now()
    record.status = next
    record.updatedAt = now
    record.statusHistory = [...(record.statusHistory ?? []), { from, to: next, reason, actor, at: now }].slice(-50)
  }

  latestActiveReport(record) {
    const reports = record.reports ?? []
    for (let i = reports.length - 1; i >= 0; i -= 1) {
      const report = reports[i]
      if (!report.suppressed && report.round === record.round) return { report, index: i }
    }
    const last = reports.length > 0 ? reports[reports.length - 1] : null
    return last ? { report: last, index: reports.length - 1 } : null
  }

  activeCountForCoordinator(coordinatorId) {
    let count = 0
    for (const task of this.tasks.values()) {
      if (task.coordinatorId === coordinatorId && NON_TERMINAL.has(task.status)) count += 1
    }
    return count
  }

  runningCount() {
    let count = 0
    for (const task of this.tasks.values()) if (task.status === 'running') count += 1
    return count
  }

  // ---------------------------------------------------------------------------
  // Delivery queue (persistent, coalesced, deduped)
  // ---------------------------------------------------------------------------

  scheduleDeliveryFlush(delay = 0) {
    if (this.disposed) return
    if (this.deliveryTimer !== null) return
    const wait = Math.max(0, delay)
    this.deliveryTimer = setTimeout(() => {
      this.deliveryTimer = null
      this.flushDeliveries().catch((err) => this.warn('flush deliveries failed:', err?.message || err))
    }, wait)
  }

  enqueueDelivery(item) {
    if (!item || !item.key) return false
    if (this.deliveredKeys.has(item.key)) return false
    if (this.pendingDeliveries.some((p) => p.key === item.key)) return false
    const now = Date.now()
    const record = item.taskId ? this.tasks.get(item.taskId) : null
    const entry = {
      key: item.key,
      kind: pickString(item.kind, 'task_report'),
      coordinatorId: record ? record.coordinatorId : String(item.coordinatorId ?? ''),
      taskId: item.taskId ?? '',
      round: Number.isFinite(item.round) ? item.round : 0,
      reportIndex: Number.isFinite(item.reportIndex) ? item.reportIndex : -1,
      reviewId: typeof item.reviewId === 'string' ? item.reviewId : '',
      reminderId: typeof item.reminderId === 'string' ? item.reminderId : '',
      createdAt: now,
      text: item.text ?? '',
      queuedWhileBusy: false,
      attemptedAt: 0,
      attempts: 0,
      lastError: '',
    }
    this.pendingDeliveries.push(entry)
    if (record) {
      if (entry.kind === 'task_report' && entry.reportIndex >= 0) {
        const report = record.reports[entry.reportIndex]
        if (report) {
          report.delivered = false
          report.queued = true
          report.deliveryKey = entry.key
        }
        record.reportError = '回报已排队，等待投递主控'
      } else if (entry.kind === 'review_result') {
        const review = this.findReview(record, entry.reviewId)
        if (review) {
          review.delivered = false
          review.shouldDeliver = true
          review.deliveryKey = entry.key
        }
      }
    }
    this.persist()
    this.scheduleDeliveryFlush(0)
    return true
  }

  findReview(record, reviewId) {
    const ver = record?.verification
    if (!ver) return null
    if (ver.review && ver.review.reviewId === reviewId) return ver.review
    return (ver.reviewHistory ?? []).find((review) => review.reviewId === reviewId) ?? null
  }

  removePendingForTask(taskId, { suppressReports = true, reason = '' } = {}) {
    const kept = []
    let removed = false
    for (const item of this.pendingDeliveries) {
      if (item.taskId === taskId) {
        removed = true
        if (item.kind === 'task_report' && item.reportIndex >= 0) {
          const record = this.tasks.get(taskId)
          const report = record?.reports?.[item.reportIndex]
          if (report) {
            report.queued = false
            report.queuedWhileBusy = false
            if (suppressReports) {
              report.suppressed = true
              report.delivered = false
              report.suppressionReason = reason || 'task_stopped'
            }
          }
        } else if (item.kind === 'review_result') {
          const record = this.tasks.get(taskId)
          const review = this.findReview(record, item.reviewId)
          if (review) {
            review.shouldDeliver = false
            review.delivered = false
            review.suppressionReason = reason || 'task_stopped'
          }
        }
      } else {
        kept.push(item)
      }
    }
    if (removed) {
      this.pendingDeliveries = kept
      this.persist()
    }
    return removed
  }

  markDeliveryDelivered(item, { persist = true } = {}) {
    this.deliveredKeys.add(item.key)
    const trimmed = [...this.deliveredKeys].slice(-2000)
    this.deliveredKeys = new Set(trimmed)
    this.pendingDeliveries = this.pendingDeliveries.filter((p) => p.key !== item.key)
    const record = this.tasks.get(item.taskId)
    const now = Date.now()
    if (record) {
      if (item.kind === 'task_report' && item.reportIndex >= 0) {
        const report = record.reports[item.reportIndex]
        if (report) {
          report.delivered = true
          report.queued = false
          report.queuedWhileBusy = item.queuedWhileBusy === true
          report.deliveredAt = now
          report.deliveryKey = item.key
        }
        record.reportError = ''
        record.updatedAt = now
      } else if (item.kind === 'review_result') {
        const review = this.findReview(record, item.reviewId)
        if (review) {
          review.delivered = true
          review.deliveredAt = now
          review.shouldDeliver = false
          review.deliveryKey = item.key
        }
        record.updatedAt = now
      } else if (item.kind === 'task_stopped') {
        record.stopDeliveredAt = now
        record.updatedAt = now
      }
    }
    if (item.reminderId) {
      const reminder = this.reminders.get(item.reminderId)
      if (reminder) {
        reminder.deliveryCount = (reminder.deliveryCount ?? 0) + 1
        reminder.lastDeliveredAt = now
        reminder.lastDeliveryKey = item.key
        reminder.updatedAt = now
      }
    }
    if (persist) this.persist()
  }

  buildMergedDeliveryText(items) {
    if (items.length === 1) return items[0].text
    const nonReport = items.some((item) => !['task_report', 'review_result', 'task_stopped'].includes(item.kind))
    const lines = [
      nonReport ? '[调度通知]' : '[任务回报]',
      `（主控正忙/离线期间合并排队 ${items.length} 条待处理通知，请逐条核对；每条含唯一交付键）`,
      `合并条目数: ${items.length}`,
    ]
    items.forEach((item, index) => {
      lines.push('', `=== 条目 ${index + 1}/${items.length} · ${item.kind} · ${item.key} ===`, item.text)
    })
    return lines.join('\n')
  }

  async keysInCoordinatorLog(coordinatorId, keys) {
    const found = new Set()
    if (!keys.length) return found
    const sessionData = this.getService('sessionData')
    if (!sessionData || typeof sessionData.open !== 'function') return found
    let data
    try {
      data = await sessionData.open(coordinatorId, { mode: 'read' })
      const events = await data.readEvents(0)
      const haystack = events.map((event) => JSON.stringify(event)).join('\n')
      for (const key of keys) {
        if (haystack.includes(key)) found.add(key)
      }
    } catch (err) {
      this.warn('scan coordinator session log failed:', err?.message || err)
    } finally {
      try { await data?.close?.() } catch {}
    }
    return found
  }

  markPendingFlags(items, { busy = false, offline = false } = {}) {
    let changed = false
    for (const item of items) {
      const before = item.queuedWhileBusy
      if (busy) item.queuedWhileBusy = true
      if (before !== item.queuedWhileBusy) changed = true
      const record = this.tasks.get(item.taskId)
      if (!record) continue
      if (item.kind === 'task_report' && item.reportIndex >= 0) {
        const report = record.reports[item.reportIndex]
        if (report) {
          if (!report.delivered) {
            report.queued = true
            if (busy) report.queuedWhileBusy = true
            if (offline) report.queuedWhileBusy = false
          }
        }
        const message = offline
          ? '主控会话当前不在线，回报已排队等待主控上线'
          : (busy ? '主控正忙，回报已队列等待空闲合并投递' : '回报已排队，等待投递主控')
        if (record.reportError !== message) {
          record.reportError = message
          changed = true
        }
      } else if (item.kind === 'review_result') {
        const review = this.findReview(record, item.reviewId)
        if (review && !review.delivered) review.shouldDeliver = true
      }
    }
    if (changed) this.persist()
  }

  async flushDeliveries() {
    if (this.disposed) return
    const ids = [...new Set(this.pendingDeliveries.map((item) => item.coordinatorId))]
    for (const coordinatorId of ids) {
      if (this.disposed) return
      if (this.flushingCoordinators.has(coordinatorId)) continue
      this.flushingCoordinators.add(coordinatorId)
      try {
        await this.flushCoordinator(coordinatorId)
      } finally {
        this.flushingCoordinators.delete(coordinatorId)
      }
    }
    if (!this.disposed && this.pendingDeliveries.length > 0) {
      this.scheduleDeliveryFlush(Math.max(1000, this.config.deliveryRetryMs * 4))
    }
  }

  async flushCoordinator(coordinatorId) {
    let items = this.pendingDeliveries
      .filter((item) => item.coordinatorId === coordinatorId)
      .sort((a, b) => a.createdAt - b.createdAt)
    if (items.length === 0) return
    const agent = this.ctx.agents.get(coordinatorId)
    if (!agent) {
      this.markPendingFlags(items, { offline: true })
      return
    }
    if (agent.status === 'running') {
      this.markPendingFlags(items, { busy: true })
      return
    }

    // If a previous attempt was persisted before a crash, check the coordinator
    // log for the delivery keys before sending so nothing is delivered twice.
    const uncertain = items.filter((item) => item.attemptedAt > 0)
    if (uncertain.length > 0) {
      const found = await this.keysInCoordinatorLog(coordinatorId, uncertain.map((item) => item.key))
      if (found.size > 0) {
        for (const item of uncertain) {
          if (found.has(item.key)) this.markDeliveryDelivered(item, { persist: false })
        }
        this.persist()
        items = items.filter((item) => this.pendingDeliveries.some((p) => p.key === item.key))
        if (items.length === 0) return
      }
    }

    if (agent.status === 'running') {
      this.markPendingFlags(items, { busy: true })
      return
    }

    const text = this.buildMergedDeliveryText(items)
    const now = Date.now()
    for (const item of items) {
      item.attemptedAt = now
      item.attempts = (item.attempts ?? 0) + 1
    }
    this.persist()
    try {
      agent.followup(userMessage(text))
    } catch (err) {
      const message = `回报投递失败：${err?.message || err}`
      for (const item of items) {
        item.lastError = message
        const record = this.tasks.get(item.taskId)
        if (record && item.kind === 'task_report') record.reportError = message
      }
      this.persist()
      this.warn(`deliver to ${coordinatorId} failed:`, err?.message || err)
      return
    }
    for (const item of items) this.markDeliveryDelivered(item, { persist: false })
    this.persist()
    this.log(`delivered ${items.length} item(s) to ${coordinatorId}${items.length > 1 ? ' (merged)' : ''}`)
  }

  flushAgentSession(agent) {
    try {
      const sessions = this.getService('sessions')
      if (sessions && typeof sessions.flush === 'function') {
        Promise.resolve(sessions.flush(agent.session)).catch(() => {})
      }
    } catch {}
  }

  handleAgentCreated(agentId) {
    if (this.disposed) return
    const pending = this.pendingDeliveries.some((item) => item.coordinatorId === agentId)
    if (pending) this.scheduleDeliveryFlush(0)
  }

  handleAgentIdle(agentId) {
    if (this.disposed) return
    const pending = this.pendingDeliveries.some((item) => item.coordinatorId === agentId)
    if (pending) this.scheduleDeliveryFlush(0)
  }

  // ---------------------------------------------------------------------------
  // Checks & verification
  // ---------------------------------------------------------------------------

  evaluateTaskChecks(record, phase = 'round') {
    const result = runChecks(record.checks ?? [], record.cwd)
    const previous = record.verification ?? emptyVerification()
    const history = Array.isArray(previous.reviewHistory) ? previous.reviewHistory : []
    record.verification = {
      status: result.status,
      checks: result.checks,
      total: result.total,
      passed: result.passed,
      failed: result.failed,
      checkedAt: result.checkedAt,
      review: previous.review ?? null,
      reviewHistory: history,
      manual: previous.manual ?? null,
    }
    return result
  }

  resetVerificationForRound(record) {
    const previous = record.verification ?? emptyVerification()
    const history = Array.isArray(previous.reviewHistory) ? [...previous.reviewHistory] : []
    if (previous.review && previous.review.status !== 'running') {
      if (!history.some((item) => item.reviewId === previous.review.reviewId)) {
        history.push(previous.review)
      }
    }
    record.verification = {
      status: 'pending',
      checks: [],
      total: 0,
      passed: 0,
      failed: 0,
      checkedAt: null,
      review: null,
      reviewHistory: history.slice(-20),
      manual: null,
    }
  }

  // ---------------------------------------------------------------------------
  // Task agent lifecycle
  // ---------------------------------------------------------------------------

  taskSelectionOfRecord(record) {
    const sessionId = record && record.taskSessionId ? String(record.taskSessionId) : ''
    const override = sessionId ? this.taskSessionModels.get(sessionId) : null
    if (override) return { ...override }
    return { ...this.currentTaskSelection() }
  }

  taskAgentOptions(record) {
    return toAgentSelection(this.taskSelectionOfRecord(record))
  }

  reviewAgentOptions() {
    const { reviewProvider, reviewModel, reviewReasoningEffort } = this.config
    return {
      provider: reviewProvider,
      model: reviewModel,
      ...(reviewReasoningEffort ? { reasoningEffort: reviewReasoningEffort } : {}),
    }
  }

  async resolvePresetOrThrow(presetId, label) {
    const resolved = await this.ctx.agentPresets.resolve(presetId)
    if (resolved?.broken) throw new Error(`${label}预设 ${presetId} 不可用：${resolved.broken}`)
    return resolved.id
  }

  async mountPreset(agentCtx, presetId) {
    installModelSelection(agentCtx)
    await this.ctx.agentPresets.mount(agentCtx, presetId)
  }

  async createTaskAgent(record) {
    const presetId = await this.resolvePresetOrThrow(record.preset || this.config.taskPreset, '任务')
    const taskSessionId = record.taskSessionId || `session-${randomUUID()}`
    let handle
    try {
      handle = await this.ctx.agents.create({
        sessionId: taskSessionId,
        meta: { cwd: record.cwd, agentPreset: presetId },
        agentOptions: this.taskAgentOptions(record),
        setup: async (agentCtx) => this.mountPreset(agentCtx, presetId),
      })
    } catch (err) {
      throw new Error(`创建任务执行会话失败：${err?.message || err}`)
    }
    record.taskSessionId = taskSessionId
    record.preset = presetId
    record.updatedAt = Date.now()
    this.applyModelSelectionToAgent(handle.agent, this.taskSelectionOfRecord(record))
    this.runtime.set(record.id, { agent: handle.agent, handle })
    this.persist()
    return handle.agent
  }

  async resumeTaskAgent(record) {
    if (!record.taskSessionId) throw new Error('任务没有可恢复的执行会话 ID')
    const existing = this.ctx.agents.get(record.taskSessionId)
    if (existing) {
      this.applyModelSelectionToAgent(existing, this.taskSelectionOfRecord(record))
      this.runtime.set(record.id, { agent: existing, handle: null, external: true })
      return existing
    }
    const presetId = await this.resolvePresetOrThrow(record.preset || this.config.taskPreset, '任务')
    let handle
    try {
      handle = await this.ctx.agents.resume({
        resumeSessionId: record.taskSessionId,
        agentOptions: this.taskAgentOptions(record),
        setup: async (agentCtx) => this.mountPreset(agentCtx, presetId),
      })
    } catch (err) {
      throw new Error(`恢复任务执行会话失败：${err?.message || err}`)
    }
    record.preset = presetId
    record.updatedAt = Date.now()
    this.applyModelSelectionToAgent(handle.agent, this.taskSelectionOfRecord(record))
    this.runtime.set(record.id, { agent: handle.agent, handle })
    this.persist()
    return handle.agent
  }

  async ensureTaskAgent(record, { preferResume = false, allowCreate = true } = {}) {
    const runtime = this.runtime.get(record.id)
    if (runtime?.agent && this.ctx.agents.get(record.taskSessionId) === runtime.agent) {
      this.applyModelSelectionToAgent(runtime.agent, this.taskSelectionOfRecord(record))
      return { agent: runtime.agent, createdNew: false, resumed: false }
    }
    if (runtime) this.runtime.delete(record.id)

    if (preferResume && record.taskSessionId) {
      try {
        const agent = await this.resumeTaskAgent(record)
        return { agent, createdNew: false, resumed: true }
      } catch (err) {
        if (!allowCreate) throw err
        this.warn(`resume task ${record.id} failed, creating replacement session:`, err?.message || err)
      }
    }
    if (!allowCreate) throw new Error('任务执行会话不在线且不允许新建会话')
    const oldSession = record.taskSessionId
    // Fresh tasks already have a pre-generated session id and no session exists
    // yet, so create under that id. Only retry/rework/resume fallbacks need a
    // replacement session id (the old session is genuinely unavailable).
    const freshTask = record.queueReason === 'new' && record.round <= 1 && !record.resumeRequested
    if (!freshTask && oldSession) {
      this.taskSessionModels.delete(String(oldSession))
      record.taskSessionId = `session-${randomUUID()}`
    }
    try {
      const agent = await this.createTaskAgent(record)
      if (!freshTask && oldSession) {
        this.recordActivity({
          type: 'task.session_replaced',
          actor: 'system',
          spaceId: record.spaceId,
          taskId: record.id,
          title: `任务「${record.title}」重建执行会话`,
          detail: `旧会话 ${oldSession} 不可用，已新建会话 ${record.taskSessionId}`,
        })
      }
      return { agent, createdNew: true, resumed: false }
    } catch (err) {
      record.taskSessionId = oldSession
      this.persist()
      throw err
    }
  }

  // ---------------------------------------------------------------------------
  // Queue & scheduling
  // ---------------------------------------------------------------------------

  schedulePump() {
    if (this.disposed) return
    if (this.pumpTimer !== null) return
    this.pumpTimer = setTimeout(() => {
      this.pumpTimer = null
      this.pumpQueue().catch((err) => this.warn('pump queue failed:', err?.message || err))
    }, 0)
  }

  async pumpQueue() {
    if (this.disposed) return
    if (this.pumping) {
      this.pumpAgain = true
      return
    }
    this.pumping = true
    try {
      do {
        this.pumpAgain = false
        while (!this.disposed && this.runningCount() < this.config.maxConcurrentTasks) {
          const queued = [...this.tasks.values()]
            .filter((task) => task.status === 'queued' && !this.starting.has(task.id))
            .sort((a, b) => (a.queuedAt ?? a.createdAt) - (b.queuedAt ?? b.createdAt))
          const next = queued[0]
          if (!next) break
          this.starting.add(next.id)
          try {
            await this.startQueuedTask(next)
          } finally {
            this.starting.delete(next.id)
          }
        }
      } while (this.pumpAgain && !this.disposed)
    } finally {
      this.pumping = false
    }
  }

  async startQueuedTask(record) {
    if (this.disposed || record.status !== 'queued') return false
    const recovery = record.queueReason === 'restart_recovery' || record.resumeRequested === true
    const preferResume = recovery || (record.queueReason !== 'new' && !!record.taskSessionId)
    let ensured
    try {
      ensured = await this.ensureTaskAgent(record, {
        preferResume,
        allowCreate: !recovery,
      })
    } catch (err) {
      if (this.disposed || record.status !== 'queued') return false
      if (recovery) {
        this.stopTask(record, 'resume_failed', `dsh 重启后恢复执行失败：${err?.message || err}`, { notify: true, actor: 'system' })
        return false
      }
      this.handleStartFailure(record, err)
      return false
    }
    if (this.disposed || record.status !== 'queued') return false

    const agent = ensured.agent
    if (record.resumeRequested) {
      record.resumeRequested = false
      record.resumeCount = (record.resumeCount ?? 0) + 1
    }
    let prompt = record.pendingPrompt || this.buildInstruction(record)
    if (ensured.createdNew && record.queueReason !== 'new') {
      prompt = `${this.buildInstruction(record)}\n\n补充要求：\n${record.pendingPrompt || ''}`
    }
    const round = record.round
    const now = Date.now()
    record.pendingPrompt = ''
    record.error = ''
    record.failureType = ''
    record.emptyContinueCount = 0
    record.reply = ''
    record.updatedAt = now
    try {
      this.setStatus(record, 'running', { reason: record.queueReason || 'start', actor: 'system' })
    } catch (err) {
      this.warn(`cannot start ${record.id}:`, err?.message || err)
      return false
    }
    record.queueReason = ''
    record.queuedAt = null
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = now
    this.recordActivity({
      type: 'task.started',
      actor: 'system',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `开始执行任务「${record.title}」第 ${round} 轮`,
      detail: [
        `执行会话 ${record.taskSessionId}`,
        record.retryCount > 0 ? `重试 ${record.retryCount}/${this.config.maxRetries}` : '',
        record.reworkCount > 0 ? `返工 ${record.reworkCount}/${this.config.maxReworks}` : '',
        record.resumeCount > 0 && recovery ? `重启恢复 #${record.resumeCount}` : '',
      ].filter(Boolean).join(' · '),
    })
    this.persist()

    const startSeq = agent.session.seq
    const followupMessage = userMessage(prompt)
    const followupMessageId = followupMessage?.id ?? ''
    try {
      agent.followup(followupMessage)
      this.flushAgentSession(agent)
    } catch (err) {
      if (record.status !== 'running' || record.round !== round) return false
      this.finishRound(record, round, {
        status: 'failed',
        reply: '',
        error: `发送任务指令失败：${err?.message || err}`,
        reason: null,
        failureType: 'model_error',
      })
      return false
    }
    this.watchTask(record, round, agent, startSeq, followupMessageId).catch((err) => {
      this.warn(`watch ${record.id} crashed:`, err?.message || err)
      if (!this.disposed && record.status === 'running' && record.round === round) {
        this.finishRound(record, round, { status: 'failed', reply: '', error: `监听任务执行失败：${err?.message || err}`, reason: null, failureType: 'model_error' })
      }
    })
    this.log(`started ${record.id} round=${round}${recovery ? ' (recovery)' : ''}`)
    return true
  }

  readReportFile(record) {
    const displayPath = record.reportPath || `report-${record.id}.md`
    const resolvedPath = path.resolve(record.cwd || process.cwd(), displayPath)
    const readAt = Date.now()
    try {
      const stat = fs.statSync(resolvedPath)
      if (!stat.isFile()) {
        return { path: displayPath, resolvedPath, exists: false, size: stat.size, content: '', truncated: false, readAt, error: '路径不是普通文件' }
      }
      const limit = this.config.reportFileMaxBytes
      let content = ''
      let truncated = false
      if (stat.size > limit) {
        const fd = fs.openSync(resolvedPath, 'r')
        try {
          const buffer = Buffer.alloc(limit)
          const bytes = fs.readSync(fd, buffer, 0, limit, 0)
          content = buffer.subarray(0, bytes).toString('utf8')
          truncated = true
        } finally {
          fs.closeSync(fd)
        }
      } else {
        content = fs.readFileSync(resolvedPath, 'utf8')
      }
      return { path: displayPath, resolvedPath, exists: true, size: stat.size, content, truncated, readAt, error: '' }
    } catch (err) {
      return {
        path: displayPath,
        resolvedPath,
        exists: false,
        size: 0,
        content: '',
        truncated: false,
        readAt,
        error: err?.code === 'ENOENT' ? '报告文件不存在' : `无法读取报告文件：${err?.message || err}`,
      }
    }
  }

  taskReportInfo(record) {
    const cwd = record.cwd || process.cwd()
    const reportPath = record.reportPath || `report-${record.id}.md`
    return { cwd, reportPath, absPath: path.resolve(cwd, reportPath) }
  }

  appendChecksChecklist(lines, record, label = '机器检查') {
    if (!record.checks || record.checks.length === 0) return
    lines.push(`${label}（共 ${record.checks.length} 项）：`)
    for (const check of record.checks) {
      lines.push(`- ${check.type} ${check.path}${check.value ? ` @ ${JSON.stringify(check.value)}` : ''}`)
    }
  }

  buildDeliveryProtocol(record) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    return [
      '交付协议（必须遵守，避免整轮白跑）：',
      `1. 先用 write 工具把主报告和 report.md 的骨架落盘（任务报告文件：${reportPath}，绝对路径：${absPath}）：章节标题一次写全（主报告按任务要求写全所有章节标题；report.md 写全任务目标、做了什么、产出文件/路径、验证结果、遗留问题等小节），暂缺内容可留占位，不要等全部调研或正文写完才第一次写文件。`,
      `2. 每完成一节或一段，立即用 edit/apply_patch 把内容写入磁盘并更新主报告与 report.md，不要攒到最后一次性写，确保任何时刻磁盘上都有已完成内容。`,
      '3. 每一步都必须有工具调用或正文输出，不要只输出 reasoning 后停下；若已在思考中整理出内容，先落盘再继续。',
      `4. 结束前必须用 bash 核对文件存在及机器检查对应的文件名、章节标题和关键词（例如 ls -l、grep -n，工作目录：${cwd}；逐项核对上面的机器检查清单），确认全部满足后再写最终回复。`,
      '5. 最终回复简明汇报：做了什么、产出文件/路径、验证结果、遗留问题。',
    ]
  }

  buildInstruction(record) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    const lines = [
      '你是被主控派发的执行会话。请直接完成下面的任务，不要向用户提问。',
      `任务 ID：${record.id}`,
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    if (record.checks && record.checks.length > 0) {
      lines.push(`机器检查（任务结束后自动运行，共 ${record.checks.length} 项）：`)
      for (const check of record.checks) {
        lines.push(`- ${check.type} ${check.path}${check.value ? ` @ ${JSON.stringify(check.value)}` : ''}`)
      }
    }
    lines.push(`工作目录：${cwd}`)
    lines.push(`任务报告文件：请把完整报告写入任务工作目录下的 ${reportPath}（绝对路径：${absPath}；包含任务目标、做了什么、产出文件/路径、验证结果与遗留问题；不要只写在最终回复里）。`)
    lines.push('完成后请在最后一条回复里简明汇报：做了什么、产出文件/路径、以及验证结果；如遇到阻塞，请在最终回复中明确说明阻塞原因。')
    lines.push(...this.buildDeliveryProtocol(record))
    return lines.join('\n')
  }

  buildRetryPrompt(record, error) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    const lines = [
      `上一轮执行未正常结束：${error || '未知错误'}`,
      '请重新尝试完成原任务。先检查当前工作目录和已有产出，避免重复已经完成的工作；完成后按原要求汇报。',
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    this.appendChecksChecklist(lines, record)
    lines.push(`工作目录：${cwd}`)
    lines.push(`任务报告文件：完成后请把完整报告写入任务工作目录下的 ${reportPath}（绝对路径：${absPath}）。`)
    lines.push(...this.buildDeliveryProtocol(record))
    return lines.join('\n')
  }

  buildReworkPrompt(record, feedback) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    const lines = [
      '主控要求你返工，请根据下面的反馈修正交付物，然后再次汇报。',
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    this.appendChecksChecklist(lines, record)
    lines.push(`工作目录：${cwd}`)
    lines.push(`任务报告文件：返工后请更新任务工作目录下的 ${reportPath}（绝对路径：${absPath}），写入最新完整报告。`)
    lines.push(`返工要求/反馈：\n${feedback}`)
    lines.push(...this.buildDeliveryProtocol(record))
    return lines.join('\n')
  }

  buildResumePrompt(record, message) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    const lines = [
      '此前任务已停止，现在主控要求你继续完成。请先检查当前工作目录与已有产出，再继续未完成部分。',
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    this.appendChecksChecklist(lines, record)
    lines.push(`工作目录：${cwd}`)
    lines.push(`任务报告文件：继续完成后请更新任务工作目录下的 ${reportPath}（绝对路径：${absPath}）。`)
    if (message) lines.push(`补充指令：${message}`)
    lines.push(...this.buildDeliveryProtocol(record))
    return lines.join('\n')
  }

  buildRecoveryPrompt(record) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    const lines = [
      'dsh 在任务执行过程中重启了。请先检查当前工作目录、已有产出和中断点，避免重复已完成的工作或重复产生副作用，然后继续完成未完成部分。',
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    this.appendChecksChecklist(lines, record)
    lines.push(`工作目录：${cwd}`)
    lines.push(`任务报告文件：继续完成后请更新任务工作目录下的 ${reportPath}（绝对路径：${absPath}）。`)
    lines.push('完成后请按原要求汇报做了什么、产出路径和验证结果。')
    lines.push(...this.buildDeliveryProtocol(record))
    return lines.join('\n')
  }

  buildEmptyContinuePrompt(record, diagnostics, continueCount) {
    const { cwd, reportPath, absPath } = this.taskReportInfo(record)
    const model = diagnostics.model || record.model || '未知模型'
    const response = diagnostics.responseId ? `，responseId=${diagnostics.responseId}` : ''
    const dsml = diagnostics.hasDsmlMarker ? '，reasoning 中含 DSML 工具调用标记' : ''
    const lines = [
      `上一回合出现模型回合空转：该回合以 completed 结束，但最后一条 assistant 消息只有 reasoning（${model}${response}${dsml}），没有正文 text，也没有工具调用，疑似模型输出异常。`,
      `这是第 ${continueCount}/${this.config.maxEmptyContinues} 次自动续跑。请立刻继续完成原任务，不要向用户提问，不要停在思考中：先把已经整理出的内容落盘，再分步补全。`,
      `任务内容：${record.content}`,
    ]
    if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
    this.appendChecksChecklist(lines, record)
    lines.push(`工作目录：${cwd}`)
    lines.push(`任务报告文件：继续完成后请更新任务工作目录下的 ${reportPath}（绝对路径：${absPath}）。`)
    lines.push(...this.buildDeliveryProtocol(record))
    return lines.join('\n')
  }

  // ---------------------------------------------------------------------------
  // Round watching & failure handling
  // ---------------------------------------------------------------------------

  emptyTurnDiagnostics(record, round, turn, info) {
    return {
      round,
      turn,
      provider: info.provider || record.provider || '',
      model: info.model || record.model || '',
      responseId: info.responseId || '',
      hasDsmlMarker: info.hasDsmlMarker === true,
      reasoningChars: info.reasoningChars || 0,
    }
  }

  formatEmptyTurnDiagnostics(diag) {
    return `turn=${diag.turn} · 模型=${diag.model || '(未知)'} · responseId=${diag.responseId || '(无)'} · reasoning含DSML标记=${diag.hasDsmlMarker ? '是' : '否'}（${diag.reasoningChars} 字符）`
  }

  async watchTask(record, round, agent, startSeq, messageId = '') {
    const totalTimeoutMs = this.config.taskTimeoutMs
    const inactivityTimeoutMs = this.config.taskInactivityTimeoutMs
    const maxEmptyContinues = this.config.maxEmptyContinues
    const deadline = Date.now() + totalTimeoutMs
    let followStartSeq = startSeq
    let targetMessageId = messageId
    let targetTurnInfo = null
    let lastEventSeq = Number.isFinite(startSeq) ? startSeq - 1 : -1
    let lastProgressAt = Date.now()
    let timeoutArmed = false
    let timeoutKind = ''
    let timeoutError = ''
    try {
      for (;;) {
        if (this.disposed) return
        if (record.status !== 'running' || record.round !== round) return
        const runtime = this.runtime.get(record.id)
        if (!agent || runtime?.agent !== agent) {
          this.finishRound(record, round, { status: 'failed', reply: '', error: '执行会话已释放，任务中断', reason: null, failureType: 'model_error' })
          return
        }
        const events = await agent.session.readEvents(followStartSeq)
        let maxSeq = lastEventSeq
        let hasNew = false
        for (const event of events) {
          if (Number.isFinite(event?.seq) && event.seq > maxSeq) {
            maxSeq = event.seq
            hasNew = true
          }
        }
        if (hasNew) {
          lastEventSeq = maxSeq
          lastProgressAt = Date.now()
        }
        if (!targetTurnInfo) targetTurnInfo = findFollowupTurnInfo(events, targetMessageId)
        const endEvent = targetTurnEndEvent(events, targetTurnInfo)

        if (timeoutArmed) {
          // Never finish (and therefore never queue a retry followup) while the
          // current turn is still running: wait for its turn/end (or for idle
          // when our followup never started) after the abort request.
          const settled = targetTurnInfo ? !!endEvent : agent.status === 'idle'
          if (settled) {
            const assistantEvents = assistantEventsInTurn(events, targetTurnInfo, endEvent)
            const lastAssistant = assistantEvents.length > 0 ? assistantEvents[assistantEvents.length - 1] : null
            const info = inspectAssistantEvent(lastAssistant)
            const reply = info.hasNonEmptyText ? info.text : ''
            const reason = endEvent?.data?.reason ?? null
            this.finishRound(record, round, {
              status: 'failed',
              reply,
              error: timeoutError,
              reason,
              failureType: 'timeout',
            })
            return
          }
        } else if (endEvent) {
          const assistantEvents = assistantEventsInTurn(events, targetTurnInfo, endEvent)
          const lastAssistant = assistantEvents.length > 0 ? assistantEvents[assistantEvents.length - 1] : null
          const info = inspectAssistantEvent(lastAssistant)
          const reason = endEvent.data?.reason ?? null
          const completed = reason?.kind === 'completed'
          const reply = info.hasNonEmptyText ? info.text : ''

          if (!completed) {
            this.finishRound(record, round, {
              status: 'failed',
              reply,
              error: `执行未正常完成：${reason ? JSON.stringify(reason) : '未找到 turn/end 事件'}`,
              reason,
              failureType: 'model_error',
            })
            return
          }

          const emptyTurn = !info.hasNonEmptyText && !info.hasToolCall
          if (emptyTurn) {
            const count = record.emptyContinueCount ?? 0
            const diag = this.emptyTurnDiagnostics(record, round, targetTurnInfo.turn, info)
            const diagnosticText = this.formatEmptyTurnDiagnostics(diag)
            if (count >= maxEmptyContinues) {
              const error = `模型回合空转（仅 reasoning，无文本/工具调用）${info.hasDsmlMarker ? '，reasoning 含 DSML 工具调用标记' : ''}${info.responseId ? `（responseId=${info.responseId}）` : ''}`
              this.recordActivity({
                type: 'task.empty_turn',
                actor: 'system',
                spaceId: record.spaceId,
                taskId: record.id,
                title: `任务「${record.title}」第 ${round} 轮模型回合空转，自动续跑已达上限（${count}/${maxEmptyContinues}）`,
                detail: `${diagnosticText} · 仅 reasoning，无文本/工具调用，未上报完成`,
              })
              this.warn(`empty_turn_limit ${record.id} round=${round} ${diagnosticText} continue=${count}/${maxEmptyContinues}`)
              this.finishRound(record, round, {
                status: 'failed',
                reply: '',
                error,
                reason,
                failureType: 'empty_turn',
              })
              return
            }

            const nextCount = count + 1
            record.emptyContinueCount = nextCount
            record.updatedAt = Date.now()
            this.recordActivity({
              type: 'task.empty_turn',
              actor: 'system',
              spaceId: record.spaceId,
              taskId: record.id,
              title: `任务「${record.title}」第 ${round} 轮模型回合空转，自动续跑 ${nextCount}/${maxEmptyContinues}`,
              detail: `${diagnosticText} · 仅 reasoning，无文本/工具调用，未运行检查、未上报完成`,
            })
            this.log(`empty_turn ${record.id} round=${round} ${diagnosticText} continue=${nextCount}/${maxEmptyContinues}`)
            this.persist()

            const prompt = this.buildEmptyContinuePrompt(record, diag, nextCount)
            const continueMessage = userMessage(prompt)
            const nextStartSeq = agent.session.seq
            try {
              agent.followup(continueMessage)
              this.flushAgentSession(agent)
            } catch (err) {
              this.finishRound(record, round, {
                status: 'failed',
                reply: '',
                error: `发送空转续跑指令失败：${err?.message || err}`,
                reason,
                failureType: 'model_error',
              })
              return
            }
            targetMessageId = continueMessage?.id ?? ''
            targetTurnInfo = null
            followStartSeq = nextStartSeq
            lastEventSeq = Number.isFinite(nextStartSeq) ? nextStartSeq - 1 : -1
            lastProgressAt = Date.now()
            continue
          }

          this.finishRound(record, round, {
            status: 'completed',
            reply,
            error: '',
            reason,
            failureType: '',
          })
          return
        }

        if (!timeoutArmed) {
          const now = Date.now()
          let error = ''
          let kind = ''
          if (now > deadline) {
            kind = 'total'
            const totalText = totalTimeoutMs >= 60000
              ? `${Math.round(totalTimeoutMs / 60000)} 分钟（${Math.round(totalTimeoutMs / 1000)}s）`
              : `${Math.max(1, Math.round(totalTimeoutMs / 1000))} 秒`
            error = `任务执行超时：总时长超过 ${totalText}`
          } else if (inactivityTimeoutMs > 0 && now - lastProgressAt > inactivityTimeoutMs) {
            kind = 'inactivity'
            const inactivityText = inactivityTimeoutMs >= 60000
              ? `${Math.round(inactivityTimeoutMs / 60000)} 分钟`
              : `${Math.max(1, Math.round(inactivityTimeoutMs / 1000))} 秒`
            error = `任务执行超时：连续 ${inactivityText}无新事件（无进展超时）`
          }
          if (error) {
            timeoutArmed = true
            timeoutKind = kind
            timeoutError = error
            // If our followup has not opened its turn yet, drop it from the inbox
            // before aborting the blocking turn so it cannot start old work later.
            if (!targetTurnInfo && targetMessageId && typeof agent.inbox?.remove === 'function') {
              try { agent.inbox.remove(targetMessageId) } catch (err) { this.warn(`drop pending followup ${record.id} failed:`, err?.message || err) }
            }
            let cancelled = false
            try {
              if (typeof agent.cancel === 'function') {
                agent.cancel({ kind: 'user' }, { keepInbox: true })
                cancelled = true
              }
            } catch (err) {
              this.warn(`cancel ${record.id} on timeout failed:`, err?.message || err)
            }
            this.warn(`timeout ${record.id} round=${round} kind=${kind} status=${agent.status} targetTurn=${targetTurnInfo?.turn ?? 'pending'} cancelled=${cancelled}: ${error}`)
            this.recordActivity({
              type: 'task.timeout',
              actor: 'system',
              spaceId: record.spaceId,
              taskId: record.id,
              title: `任务「${record.title}」第 ${round} 轮执行超时（${kind === 'total' ? '总超时' : '无进展超时'}），${cancelled ? '中止当前回合' : '等待当前回合结束'}`,
              detail: `${error} · ${targetTurnInfo ? `当前回合 turn=${targetTurnInfo.turn}` : 'followup 尚未开始'} · 当前回合结束后再失败/重试，避免轮次重叠`,
            })
            this.persist()
            continue
          }
        }
        await sleep(350)
      }
    } catch (err) {
      if (!this.disposed && record.status === 'running' && record.round === round) {
        this.finishRound(record, round, { status: 'failed', reply: '', error: `监听任务执行失败：${err?.message || err}`, reason: null, failureType: 'model_error' })
      }
    }
  }

  finishRound(record, round, { status, reply = '', error = '', reason = null, failureType = '' }) {
    if (record.status !== 'running' || record.round !== round) return
    const now = Date.now()
    const normalizedFailure = status === 'completed' ? '' : normalizeFailureType(failureType)
    record.reply = reply || ''
    record.lastTurnReason = reason
    record.failureType = normalizedFailure
    const checkResult = this.evaluateTaskChecks(record, 'round')
    this.recordActivity({
      type: 'task.verification',
      actor: 'system',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `任务「${record.title}」第 ${round} 轮机器检查：${checkResult.status === 'passed' ? '通过' : checkResult.status === 'failed' ? '未通过' : '未设置'}`,
      detail: checkResult.status === 'skipped'
        ? '未配置机器检查，等待主控人工核对'
        : `${checksSummary(checkResult)}${checkResult.failed > 0 ? ` · ${checkResult.checks.filter((c) => c.status !== 'passed').map((c) => `${c.path}: ${c.detail}`).join('；')}` : ''}`,
    })

    if (status === 'completed') {
      record.error = ''
      record.failureType = ''
      record.reply = reply || ''
      this.setStatus(record, 'verifying', { reason: 'round_completed', actor: 'executor' })
      record.updatedAt = now
      const reportIndex = record.reports.length
      const report = {
        round,
        status: 'completed',
        reply: truncate(record.reply || failureFallbackReply(''), this.config.reportMaxChars),
        error: '',
        failureType: '',
        at: now,
        delivered: false,
        queuedWhileBusy: false,
        queued: false,
        suppressed: false,
        autoRetry: false,
        deliveryKey: `report:${record.id}:${round}:${reportIndex}`,
        file: this.readReportFile(record),
      }
      record.reports.push(report)
      const space = this.spaces.get(record.spaceId)
      if (space) space.updatedAt = now
      this.recordActivity({
        type: 'task.reported',
        actor: 'executor',
        spaceId: record.spaceId,
        taskId: record.id,
        title: `任务「${record.title}」第 ${round} 轮执行完成`,
        detail: oneLine(report.reply, 180),
      })
      this.persist()
      this.enqueueDelivery({
        key: report.deliveryKey,
        kind: 'task_report',
        taskId: record.id,
        round,
        reportIndex,
        text: this.formatReport(record, report),
      })
      this.schedulePump()
      this.log(`finished ${record.id} round=${round} status=completed checks=${checkResult.status}`)
      return
    }

    // Failed round: run the retry policy or stop and notify.
    this.recordFailedAttempt(record, {
      round,
      reply,
      error: error || '执行失败',
      reason,
      fromStatus: 'running',
      checkResult,
      failureType: normalizedFailure,
    })
  }

  handleStartFailure(record, err) {
    if (record.status !== 'queued') return
    this.recordFailedAttempt(record, {
      round: record.round,
      reply: '',
      error: `启动执行会话失败：${err?.message || err}`,
      reason: null,
      fromStatus: 'queued',
      checkResult: null,
      failureType: 'model_error',
    })
  }

  recordFailedAttempt(record, { round, reply, error, reason, fromStatus, checkResult, failureType = '' }) {
    const now = Date.now()
    const normalizedFailure = normalizeFailureType(failureType)
    const failureLabel = failureTypeLabel(normalizedFailure)
    record.reply = reply || ''
    record.error = error
    record.failureType = normalizedFailure
    record.lastTurnReason = reason ?? null
    const replyText = truncate(record.reply || failureFallbackReply(normalizedFailure), this.config.reportMaxChars)
    const failureDetail = oneLine([
      failureLabel ? `失败类型：${failureLabel}（${normalizedFailure}）` : '',
      error,
    ].filter(Boolean).join(' · '), 240)
    if (record.retryCount < this.config.maxRetries) {
      record.retryCount += 1
      const reportIndex = record.reports.length
      record.reports.push({
        round,
        status: 'failed',
        reply: replyText,
        error,
        failureType: normalizedFailure,
        at: now,
        delivered: false,
        queuedWhileBusy: false,
        queued: false,
        suppressed: true,
        autoRetry: true,
        deliveryKey: `suppressed:${record.id}:${round}:${reportIndex}`,
        file: this.readReportFile(record),
      })
      if (fromStatus === 'running') {
        this.setStatus(record, 'queued', { reason: 'retry', actor: 'system' })
      }
      record.round = round + 1
      record.queueReason = 'retry'
      record.queuedAt = now
      record.pendingPrompt = this.buildRetryPrompt(record, error)
      record.resumeRequested = false
      record.updatedAt = now
      const space = this.spaces.get(record.spaceId)
      if (space) space.updatedAt = now
      this.recordActivity({
        type: 'task.retry',
        actor: 'system',
        spaceId: record.spaceId,
        taskId: record.id,
        title: `任务「${record.title}」第 ${round} 轮失败${failureLabel ? `（${failureLabel}）` : ''}，自动重试 ${record.retryCount}/${this.config.maxRetries}`,
        detail: failureDetail,
      })
      this.persist()
      this.schedulePump()
      this.log(`retry ${record.id} failedRound=${round} nextRound=${record.round} retry=${record.retryCount}/${this.config.maxRetries} failureType=${normalizedFailure || 'none'}`)
      return
    }

    // Retries exhausted: stop the task and deliver a failure report.
    const reportIndex = record.reports.length
    const report = {
      round,
      status: 'failed',
      reply: replyText,
      error,
      failureType: normalizedFailure,
      at: now,
      delivered: false,
      queuedWhileBusy: false,
      queued: false,
      suppressed: false,
      autoRetry: false,
      deliveryKey: `report:${record.id}:${round}:${reportIndex}`,
      file: this.readReportFile(record),
    }
    record.reports.push(report)
    this.setStatus(record, 'stopped', { reason: 'retries_exhausted', actor: 'system' })
    record.stopReason = 'retries_exhausted'
    record.updatedAt = now
    record.queueReason = ''
    record.queuedAt = null
    record.pendingPrompt = ''
    record.error = error
    record.failureType = normalizedFailure
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = now
    this.recordActivity({
      type: 'task.stopped',
      actor: 'system',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `任务「${record.title}」失败重试超限，已停止${failureLabel ? `（${failureLabel}）` : ''}`,
      detail: `${checksSummary(checkResult || record.verification)} · ${failureDetail}`,
    })
    this.persist()
    this.enqueueDelivery({
      key: report.deliveryKey,
      kind: 'task_report',
      taskId: record.id,
      round,
      reportIndex,
      text: this.formatReport(record, report),
    })
    this.schedulePump()
    this.log(`stopped ${record.id} round=${round} reason=retries_exhausted failureType=${normalizedFailure || 'none'}`)
  }

  // ---------------------------------------------------------------------------
  // Report rendering
  // ---------------------------------------------------------------------------

  formatReport(record, report) {
    const statusText = report.status === 'completed' ? 'completed（已完成，待核对）' : 'failed（执行失败）'
    const space = this.spaces.get(record.spaceId)
    const ver = record.verification ?? emptyVerification()
    const lines = [
      '[任务回报]',
      `交付键: ${report.deliveryKey || ''}`,
      `task_id: ${record.id}`,
      `标题: ${record.title}`,
      space ? `所属事项: ${space.name}（${space.id}）` : `所属事项: ${record.spaceId || '(未归类)'}`,
      `状态: ${statusText}`,
      `任务状态: ${record.status}${record.stopReason ? `（${record.stopReason}）` : ''}`,
      `轮次: ${report.round}`,
      `执行会话: ${record.taskSessionId}`,
      `模型: ${record.model}${record.reasoningEffort ? ` / effort=${record.reasoningEffort}` : ''}`,
      record.doneWhen ? `完成标准: ${record.doneWhen}` : null,
      `机器检查: ${checksSummary(ver)}`,
    ]
    for (const check of ver.checks ?? []) {
      lines.push(`  - [${check.status === 'passed' ? '通过' : '未通过'}] ${check.type} ${check.path}${check.value ? ` @ ${JSON.stringify(check.value)}` : ''}：${check.detail}`)
    }
    if (report.failureType) lines.push(`失败类型: ${failureTypeLabel(report.failureType)}（${report.failureType}）`)
    if (report.error) lines.push(`错误: ${truncate(report.error, 400)}`)
    if (report.file) {
      if (report.file.exists) {
        lines.push(`报告文件: ${report.file.resolvedPath || report.file.path}（${report.file.size} 字节${report.file.truncated ? '，内容已截断' : ''}）`)
        if (report.file.content) lines.push(`报告文件内容:\n${truncate(report.file.content, 3000)}`)
      } else {
        lines.push(`报告文件: ${report.file.resolvedPath || report.file.path}（未找到：${report.file.error || '文件不存在'}）`)
      }
    }
    lines.push(`最终回复:\n${report.reply || failureFallbackReply(report.failureType)}`)
    lines.push('')
    if (record.status === 'stopped') {
      lines.push(`任务已停止（原因：${record.stopReason || 'unknown'}）。请向用户汇报并等待决定；如需继续请先获得用户确认，再调用 assignment_resume 续跑，或调用 assignment_takeover 接手。`)
    } else {
      lines.push(`请核对结果：确认完成用 assignment_summary 结案（必须提供 conclusion、evidence、open_issues）；可先用 assignment_review 派只读复核会话；如需返工用 assignment_send（返工上限 ${this.config.maxReworks} 次）。`)
    }
    if (space) lines.push('结案后请用 space_context_write 更新所属事项的 context.md（如 最新进展、进展、下一步）。')
    return lines.filter(Boolean).join('\n')
  }

  formatReviewReport(record, review) {
    const statusText = review.status === 'passed' ? 'passed（通过）' : review.status === 'failed' ? 'failed（不通过）' : 'error（无法解析/复核失败）'
    const lines = [
      '[复核回报]',
      `交付键: ${review.deliveryKey || ''}`,
      `task_id: ${record.id}`,
      `标题: ${record.title}`,
      `复核 ID: ${review.reviewId}`,
      `复核会话: ${review.reviewSessionId}`,
      `复核模型: ${review.model}`,
      `轮次: ${review.round}`,
      `复核结论: ${statusText}`,
      `当前任务状态: ${record.status}`,
      `复核摘要: ${review.summary || '(无)'}`,
    ]
    if (review.evidence.length > 0) {
      lines.push('复核证据:')
      for (const item of review.evidence) lines.push(`- ${item}`)
    }
    if (review.issues.length > 0) {
      lines.push('复核问题:')
      for (const item of review.issues) lines.push(`- ${item}`)
    } else {
      lines.push('复核问题: 无')
    }
    if (review.error) lines.push(`错误: ${review.error}`)
    lines.push('')
    if (review.status === 'passed') {
      lines.push('请核对后调用 assignment_summary 结案（必须提供 conclusion、evidence、open_issues），并登记 deliverables。')
    } else if (review.status === 'failed') {
      lines.push(`独立复核未通过。请用 assignment_send 返工（剩余返工额度：${Math.max(0, this.config.maxReworks - record.reworkCount)} 次），或重新派复核；返工超限将自动停止。`)
    } else {
      lines.push('复核结论无法解析。可重新调用 assignment_review 复核，或人工核对后决定是否结案/返工。')
    }
    return lines.join('\n')
  }

  formatStopReport(record, reason, detail, issues = []) {
    const space = this.spaces.get(record.spaceId)
    const lines = [
      '[任务停止]',
      `task_id: ${record.id}`,
      `标题: ${record.title}`,
      space ? `所属事项: ${space.name}（${space.id}）` : null,
      `状态: stopped`,
      `停止原因: ${reason}`,
      `轮次: ${record.round}`,
      `重试次数: ${record.retryCount}/${this.config.maxRetries} · 返工次数: ${record.reworkCount}/${this.config.maxReworks}`,
      `机器检查: ${checksSummary(record.verification)}`,
      detail ? `说明: ${detail}` : null,
    ]
    if (issues.length > 0) {
      lines.push('遗留问题:')
      for (const issue of issues) lines.push(`- ${issue}`)
    }
    if (record.error && record.error !== detail) lines.push(`最后错误: ${truncate(record.error, 300)}`)
    lines.push('')
    lines.push('请向用户汇报并等待决定。不要自动无限重试；如需继续，请先获得用户确认后调用 assignment_resume 续跑，或调用 assignment_takeover 接手。')
    return lines.filter(Boolean).join('\n')
  }

  // ---------------------------------------------------------------------------
  // Task operations
  // ---------------------------------------------------------------------------

  async createTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const content = String(args?.content ?? '').trim()
    if (!content) throw new Error('content 不能为空：请写明要执行的任务内容')
    const space = this.resolveTaskSpace(args?.space_id)
    if (this.activeCountForCoordinator(coordinator.id) >= this.config.maxTasksPerCoordinator) {
      throw new Error(`未完成任务已达上限 ${this.config.maxTasksPerCoordinator}，请等待任务结案或先取消/停止未完成任务`)
    }
    let checks = normalizeChecks(args?.checks)

    const baseCwd = coordinator.session.header?.cwd || process.cwd()
    const cwd = args?.cwd ? path.resolve(baseCwd, String(args.cwd)) : baseCwd
    fs.mkdirSync(cwd, { recursive: true })

    const title = String(args?.title ?? '').trim() || content.replace(/\s+/g, ' ').slice(0, 40)
    const doneWhen = args?.done_when ? String(args.done_when).trim() : ''
    const { taskProvider, taskModel, taskReasoningEffort, taskPreset } = this.config
    const presetId = await this.resolvePresetOrThrow(taskPreset, '任务')

    const taskId = `t-${randomUUID().slice(0, 8)}`
    const taskSessionId = `session-${randomUUID()}`
    const reportPath = pickString(args?.report_path, `report-${taskId}.md`)
    if (!checks.some((check) => check.type === 'file_exists' && check.path === reportPath)) {
      checks = [...checks, { type: 'file_exists', path: reportPath, value: '', label: '任务报告文件', caseSensitive: true }]
    }
    const now = Date.now()
    const record = {
      id: taskId,
      spaceId: space.id,
      title,
      content,
      doneWhen,
      reportPath,
      checks,
      cwd,
      coordinatorId: coordinator.id,
      taskSessionId,
      status: 'queued',
      stopReason: '',
      queueReason: 'new',
      queuedAt: now,
      pendingPrompt: '',
      resumeRequested: false,
      provider: taskProvider,
      modelName: taskModel,
      reasoningEffort: taskReasoningEffort,
      model: `${taskProvider}/${taskModel}`,
      preset: presetId,
      round: 1,
      retryCount: 0,
      reworkCount: 0,
      resumeCount: 0,
      emptyContinueCount: 0,
      stopNoticeSeq: 0,
      reports: [],
      deliverables: [],
      reply: '',
      conclusion: '',
      error: '',
      failureType: '',
      reportError: '',
      lastTurnReason: null,
      verification: emptyVerification(),
      reworkHistory: [],
      statusHistory: [{ from: '', to: 'queued', reason: 'created', actor: 'coordinator', at: now }],
      createdAt: now,
      updatedAt: now,
      closedAt: null,
      takenOverAt: null,
      takenOverNote: '',
    }
    record.pendingPrompt = this.buildInstruction(record)
    this.tasks.set(taskId, record)
    space.updatedAt = now
    this.recordActivity({
      type: 'task.created',
      actor: 'coordinator',
      spaceId: space.id,
      taskId,
      title: `派发任务「${title}」`,
      detail: [
        `事项「${space.name}」`,
        `执行会话 ${taskSessionId}`,
        this.taskModelLabel(),
        checks.length > 0 ? `机器检查 ${checks.length} 项` : '未设置机器检查',
        `报告文件 ${reportPath}`,
        '排队等待执行',
      ].join(' · '),
    })
    this.persist()
    this.schedulePump()
    this.log(`created ${taskId} -> ${taskSessionId} (${this.taskModelLabel()}) space=${space.id} checks=${checks.length}`)
    return {
      task_id: taskId,
      title,
      session_id: taskSessionId,
      status: record.status,
      model: this.taskModelLabel(),
      preset: presetId,
      space_id: space.id,
      space_name: space.name,
      checks_count: checks.length,
      report_path: reportPath,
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
      const c = counts.get(id) ?? { total: 0, running: 0, awaiting: 0, queued: 0 }
      c.total += 1
      if (task.status === 'running') c.running += 1
      if (task.status === 'verifying') c.awaiting += 1
      if (task.status === 'queued') c.queued += 1
      counts.set(id, c)
    }
    return counts
  }

  normalizeEvidenceList(input, fieldName) {
    if (input === undefined || input === null) return []
    if (!Array.isArray(input)) throw new Error(`${fieldName} 必须是字符串数组`)
    return input
      .map((item) => {
        if (typeof item === 'string') return item.trim()
        if (item && typeof item === 'object') return String(item.detail ?? item.summary ?? item.note ?? item.path ?? JSON.stringify(item)).trim()
        return String(item ?? '').trim()
      })
      .filter(Boolean)
  }

  async summarizeTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    return this.finalizeTask(record, args, { actor: 'coordinator' })
  }

  async completeTaskByUser(args) {
    const record = this.getRecord(args?.task_id)
    return this.finalizeTask(record, args, { actor: 'user' })
  }

  validateDeliverables(record, incoming, now) {
    const validated = []
    const missing = []
    const cwd = record.cwd || process.cwd()
    for (const item of Array.isArray(incoming) ? incoming : []) {
      if (!item || typeof item !== 'object') continue
      const rawPath = typeof item.path === 'string' ? item.path.trim() : ''
      const name = String(item.name ?? '').trim() || (rawPath ? path.basename(rawPath) : '')
      const note = typeof item.note === 'string' ? item.note.trim() : ''
      if (!name && !rawPath) continue
      if (!rawPath) {
        missing.push(`「${name || '未命名'}」缺少 path`)
        continue
      }
      if (validated.length >= this.config.maxDeliverablesPerTask) break
      const resolvedPath = path.resolve(cwd, rawPath)
      let exists = false
      let size = null
      let isDir = false
      let error = ''
      try {
        const stat = fs.statSync(resolvedPath)
        exists = true
        size = stat.size
        isDir = stat.isDirectory()
      } catch (err) {
        error = err?.code === 'ENOENT' ? '文件不存在' : `无法访问：${err?.message || err}`
      }
      if (!exists) {
        missing.push(`「${name || rawPath}」-> ${rawPath}（${error}）`)
        continue
      }
      validated.push({
        id: `d-${randomUUID().slice(0, 8)}`,
        name: name || rawPath,
        path: rawPath,
        resolvedPath,
        exists: true,
        size,
        isDir,
        checkedAt: now,
        error: '',
        note,
        addedAt: now,
      })
    }
    if (missing.length > 0) {
      throw new Error(`交付物校验失败，不能结案：${missing.join('；')}。请确认交付物路径存在（相对任务工作目录 ${cwd} 或绝对路径）后重试`)
    }
    return validated
  }

  async finalizeTask(record, args, { actor = 'coordinator' } = {}) {
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案`)
    if (record.status === 'cancelled') throw new Error(`任务 ${record.id} 已取消，无法结案`)
    if (record.status === 'stopped') throw new Error(`任务 ${record.id} 已停止（${record.stopReason || 'unknown'}），不能直接结案；请先 assignment_resume 续跑或 assignment_takeover 接手`)
    if (record.status === 'queued' || record.status === 'running') {
      throw new Error(`任务 ${record.id} 仍处于 ${record.status}，必须等待回报送达并核对后才能结案`)
    }
    if (record.status !== 'verifying' && record.status !== 'taken_over') {
      throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，不能结案`)
    }

    const conclusion = String(args?.conclusion ?? '').trim() || (actor === 'user' ? '用户在工作台标记完成' : '')
    if (!conclusion) throw new Error('conclusion 不能为空：结案必须写明核对结论')
    let evidence = this.normalizeEvidenceList(args?.evidence, 'evidence')
    if (evidence.length === 0) {
      if (actor === 'user') evidence = ['工作台操作：用户手动标记完成']
      else throw new Error('evidence 至少提供一条核对证据（例如文件检查结果、复核结论或读取核对内容）')
    }
    const openIssues = this.normalizeEvidenceList(args?.open_issues ?? args?.openIssues, 'open_issues')

    if (record.status === 'verifying') {
      const latest = this.latestActiveReport(record)
      if (!latest || !latest.report.delivered) {
        throw new Error('本轮回报尚未送达主控，不能结案；请等待 [任务回报] 送达并核对')
      }
      const review = record.verification?.review
      if (review && review.status === 'running') throw new Error('独立复核仍在进行中，请等待 [复核回报] 后再结案')
      if (review && review.status === 'failed') throw new Error('独立复核未通过，不能结案；请先 assignment_send 返工或重新复核')
    }

    // Re-run machine checks at close/takeover so fixes made during rework or
    // after takeover are evaluated against the current files.
    const checkResult = this.evaluateTaskChecks(record, 'close')
    if (checkResult.status === 'failed') {
      this.persist()
      const failed = checkResult.checks.filter((c) => c.status !== 'passed').map((c) => `${c.path}: ${c.detail}`).join('；')
      throw new Error(`机器检查未通过（${checkResult.passed}/${checkResult.total}）：${failed}。不能结案；请返工或修复后重新核对`)
    }

    const now = Date.now()
    const validated = this.validateDeliverables(record, args?.deliverables, now)

    const previous = record.status
    record.verification.manual = {
      conclusion,
      evidence,
      openIssues,
      at: now,
    }
    record.conclusion = conclusion
    record.closedAt = now
    record.updatedAt = now
    this.setStatus(record, 'closed', { reason: 'summary', actor })
    record.closedAt = now

    for (const entry of validated) {
      const existing = record.deliverables.find((item) => item.name === entry.name && item.path === entry.path)
      if (existing) {
        Object.assign(existing, {
          resolvedPath: entry.resolvedPath,
          exists: entry.exists,
          size: entry.size,
          isDir: entry.isDir,
          checkedAt: entry.checkedAt,
          error: entry.error,
          ...(entry.note ? { note: entry.note } : {}),
        })
        continue
      }
      if (record.deliverables.length >= this.config.maxDeliverablesPerTask) break
      record.deliverables.push(entry)
    }

    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = now
    const review = record.verification.review
    const reviewText = review ? ` · 复核 ${review.status}` : ''
    this.recordActivity({
      type: 'task.closed',
      actor,
      spaceId: record.spaceId,
      taskId: record.id,
      title: `结案任务「${record.title}」`,
      detail: [
        conclusion,
        checksSummary(record.verification),
        reviewText.trim(),
        record.deliverables.length > 0 ? `交付物 ${record.deliverables.length} 项` : '',
        openIssues.length > 0 ? `遗留问题 ${openIssues.length} 项` : '无遗留问题',
      ].filter(Boolean).join(' · '),
    })
    this.persist()
    this.log(`closed ${record.id} checks=${checkResult.status} review=${review?.status || 'none'} actor=${actor}`)
    return {
      task_id: record.id,
      title: record.title,
      status: 'closed',
      previous_status: previous,
      conclusion: record.conclusion,
      reply: truncate(record.reply, 2000),
      evidence,
      open_issues: openIssues,
      verification_status: record.verification.status,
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
        const ver = task.verification ?? emptyVerification()
        return {
          task_id: task.id,
          title: task.title,
          status: task.status,
          space_id: task.spaceId,
          space_name: space?.name ?? '',
          model: `${task.model}${task.reasoningEffort ? `/${task.reasoningEffort}` : ''}`,
          session_id: task.taskSessionId,
          reported: task.status !== 'running' && task.status !== 'queued',
          reply_excerpt: truncate(task.reply, 200),
          checks_summary: checksSummary(ver),
          review_status: ver.review?.status ?? '',
          rework_count: task.reworkCount ?? 0,
          retry_count: task.retryCount ?? 0,
          stop_reason: task.stopReason ?? '',
          created_at: new Date(task.createdAt).toISOString(),
          updated_at: new Date(task.updatedAt).toISOString(),
        }
      })
    return { tasks }
  }

  removeRuntimeForTask(record, { cancel = false, keepInbox = false } = {}) {
    const runtime = this.runtime.get(record.id)
    if (!runtime) return
    this.runtime.delete(record.id)
    if (cancel && runtime.agent) {
      try {
        runtime.agent.cancel({ kind: 'user' }, { keepInbox })
      } catch (err) {
        this.warn(`cancel ${record.id} failed:`, err?.message || err)
      }
    }
  }

  stopTask(record, reason, detail, { notify = false, actor = 'coordinator', issues = [] } = {}) {
    if (!record) return null
    if (['closed', 'cancelled', 'taken_over'].includes(record.status)) return record
    const was = record.status
    if (record.status !== 'stopped') {
      try {
        this.setStatus(record, 'stopped', { reason, actor })
      } catch (err) {
        this.warn(`cannot stop ${record.id}:`, err?.message || err)
        return record
      }
    }
    const now = Date.now()
    record.stopReason = reason
    record.error = detail || record.error
    record.queueReason = ''
    record.queuedAt = null
    record.pendingPrompt = ''
    record.resumeRequested = false
    record.updatedAt = now
    this.removeRuntimeForTask(record, { cancel: was === 'running' })
    this.removePendingForTask(record.id, { suppressReports: true, reason: `stopped:${reason}` })
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = now
    this.recordActivity({
      type: 'task.stopped',
      actor,
      spaceId: record.spaceId,
      taskId: record.id,
      title: `停止任务「${record.title}」`,
      detail: [reason, oneLine(detail || '', 200), issues.length > 0 ? `问题：${issues.join('；')}` : ''].filter(Boolean).join(' · '),
    })
    if (notify) {
      record.stopNoticeSeq = (record.stopNoticeSeq ?? 0) + 1
      const key = `stop:${record.id}:${record.round}:${reason}:${record.stopNoticeSeq}`
      this.enqueueDelivery({
        key,
        kind: 'task_stopped',
        coordinatorId: record.coordinatorId,
        taskId: record.id,
        round: record.round,
        reportIndex: -1,
        text: this.formatStopReport(record, reason, detail, issues),
      })
    }
    this.persist()
    this.schedulePump()
    this.log(`stopped ${record.id} reason=${reason}`)
    return record
  }

  async sendToTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    const message = String(args?.message ?? '').trim()
    if (!message) throw new Error('message 不能为空')
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案，不能再发送指令`)
    if (record.status === 'cancelled') throw new Error(`任务 ${record.id} 已取消，不能再发送指令`)
    if (record.status === 'taken_over') throw new Error(`任务 ${record.id} 已由主控接手，不能再发送指令`)
    if (record.status === 'stopped') {
      throw new Error(`任务 ${record.id} 已停止（${record.stopReason || 'unknown'}），不能直接发送指令；请先 assignment_resume 续跑`)
    }
    if (record.status === 'queued') {
      record.pendingPrompt = `${record.pendingPrompt || this.buildInstruction(record)}\n\n追加指令：\n${message}`
      record.updatedAt = Date.now()
      this.recordActivity({
        type: 'task.sent',
        actor: 'coordinator',
        spaceId: record.spaceId,
        taskId: record.id,
        title: `向排队中的任务「${record.title}」追加指令`,
        detail: oneLine(message, 160),
      })
      this.persist()
      return { task_id: record.id, status: 'queued', note: '已追加到排队任务的指令中' }
    }
    if (record.status === 'running') {
      const runtime = this.runtime.get(record.id)
      const agent = runtime?.agent
      if (!agent || this.ctx.agents.get(record.taskSessionId) !== agent) {
        throw new Error(`任务 ${record.id} 的执行会话不在线`)
      }
      agent.followup(userMessage(message))
      record.updatedAt = Date.now()
      this.recordActivity({
        type: 'task.sent',
        actor: 'coordinator',
        spaceId: record.spaceId,
        taskId: record.id,
        title: `向运行中的任务「${record.title}」追加指令`,
        detail: oneLine(message, 160),
      })
      this.persist()
      return { task_id: record.id, status: 'running', note: '已追加到运行中的任务会话（下一轮处理）' }
    }
    if (record.status === 'verifying') {
      const result = this.requestRework(record, message, { source: 'coordinator', actor: 'coordinator' })
      if (result.stopped) {
        return { task_id: record.id, status: 'stopped', note: `返工次数已达上限（${this.config.maxReworks}），任务已停止并上报，请等待用户决定` }
      }
      return { task_id: record.id, status: 'queued', note: `已排队返工（第 ${result.round} 轮，返工 ${record.reworkCount}/${this.config.maxReworks}）` }
    }
    throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，不能发送指令`)
  }

  requestRework(record, message, { source = 'coordinator', actor = 'coordinator', issues = [], reviewId = '' } = {}) {
    if (record.status !== 'verifying') {
      throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，不能返工`)
    }
    if (record.reworkCount >= this.config.maxReworks) {
      const review = record.verification?.review
      const limitIssues = issues.length > 0 ? issues : (review?.issues ?? [])
      this.stopTask(record, 'rework_limit', `返工次数已达上限（${this.config.maxReworks}），已停止任务并上报`, {
        notify: true,
        actor: 'system',
        issues: limitIssues,
      })
      return { stopped: true, round: record.round }
    }
    const now = Date.now()
    const newRound = record.round + 1
    record.reworkCount += 1
    record.round = newRound
    record.reworkHistory = [...(record.reworkHistory ?? []), {
      round: newRound,
      at: now,
      source,
      feedback: message,
      issues: issues.map(String).filter(Boolean),
      reviewId,
    }]
    this.resetVerificationForRound(record)
    record.reply = ''
    record.error = ''
    record.conclusion = ''
    record.closedAt = null
    record.stopReason = ''
    record.queueReason = 'rework'
    record.queuedAt = now
    record.pendingPrompt = this.buildReworkPrompt(record, message)
    record.resumeRequested = false
    record.updatedAt = now
    this.setStatus(record, 'queued', { reason: source === 'auto_review' ? 'auto_rework' : 'rework', actor })
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = now
    this.recordActivity({
      type: 'task.rework',
      actor,
      spaceId: record.spaceId,
      taskId: record.id,
      title: `返工任务「${record.title}」第 ${newRound} 轮（返工 ${record.reworkCount}/${this.config.maxReworks}）`,
      detail: [source === 'auto_review' ? '自动返工（复核未通过）' : source === 'user' ? '用户在工作台要求返工' : '主控要求返工', oneLine(message, 200)].filter(Boolean).join(' · '),
    })
    this.persist()
    this.schedulePump()
    this.log(`rework ${record.id} round=${newRound} rework=${record.reworkCount}/${this.config.maxReworks} source=${source}`)
    return { stopped: false, round: newRound }
  }

  resumeTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    return this.resumeTaskRecord(record, args, 'coordinator')
  }

  resumeTaskByUser(args) {
    const record = this.getRecord(args?.task_id)
    return this.resumeTaskRecord(record, args, 'user')
  }

  resumeTaskRecord(record, args, actor = 'coordinator') {
    if (record.status !== 'stopped') {
      throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，只有停止（stopped）的任务可以续跑`)
    }
    const message = typeof args?.message === 'string' ? args.message.trim() : ''
    const now = Date.now()
    record.round += 1
    record.retryCount = 0
    record.reworkCount = 0
    record.resumeCount = (record.resumeCount ?? 0) + 1
    record.stopReason = ''
    record.error = ''
    record.conclusion = ''
    record.closedAt = null
    record.queueReason = 'resume'
    record.queuedAt = now
    record.resumeRequested = false
    this.resetVerificationForRound(record)
    record.pendingPrompt = this.buildResumePrompt(record, message)
    record.updatedAt = now
    this.setStatus(record, 'queued', { reason: 'resume', actor })
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = now
    this.recordActivity({
      type: 'task.resumed',
      actor,
      spaceId: record.spaceId,
      taskId: record.id,
      title: `续跑任务「${record.title}」第 ${record.round} 轮`,
      detail: message ? oneLine(message, 160) : (actor === 'user' ? '用户在工作台续跑' : '重新排队执行'),
    })
    this.persist()
    this.schedulePump()
    this.log(`resumed ${record.id} round=${record.round} actor=${actor}`)
    return { task_id: record.id, status: 'queued', round: record.round }
  }

  takeoverTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    if (record.status === 'closed' || record.status === 'cancelled') {
      throw new Error(`任务 ${record.id} 已${record.status === 'closed' ? '结案' : '取消'}，无法接手`)
    }
    if (record.status === 'taken_over') {
      return { task_id: record.id, status: 'taken_over', note: record.takenOverNote || '任务已由主控接手' }
    }
    const note = typeof args?.note === 'string' ? args.note.trim() : ''
    const was = record.status
    record.takenOverNote = note
    record.takenOverAt = Date.now()
    record.updatedAt = Date.now()
    record.pendingPrompt = ''
    record.queueReason = ''
    record.queuedAt = null
    record.resumeRequested = false
    this.setStatus(record, 'taken_over', { reason: 'takeover', actor: 'coordinator' })
    this.removeRuntimeForTask(record, { cancel: was === 'running' })
    this.removePendingForTask(record.id, { suppressReports: true, reason: 'taken_over' })
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = Date.now()
    this.recordActivity({
      type: 'task.taken_over',
      actor: 'coordinator',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `主控接手任务「${record.title}」`,
      detail: note || `原状态 ${was}`,
    })
    this.persist()
    this.schedulePump()
    this.log(`taken over ${record.id} from ${was}`)
    return { task_id: record.id, status: 'taken_over', note: note || '任务已由主控接手；可在核对后调用 assignment_summary 结案' }
  }

  stopTaskByCoordinator(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    return this.stopTaskRecord(record, args, 'coordinator')
  }

  stopTaskByUser(args) {
    const record = this.getRecord(args?.task_id)
    return this.stopTaskRecord(record, args, 'user')
  }

  stopTaskRecord(record, args, actor = 'coordinator') {
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案，无法停止`)
    if (record.status === 'cancelled') throw new Error(`任务 ${record.id} 已取消`)
    if (record.status === 'taken_over') throw new Error(`任务 ${record.id} 已由主控接手`)
    if (record.status === 'stopped') throw new Error(`任务 ${record.id} 已处于停止状态（${record.stopReason || 'unknown'}）`)
    const reason = String(args?.reason ?? '').trim() || 'manual'
    this.stopTask(record, 'manual', reason === 'manual' ? (actor === 'user' ? '用户在工作台停止任务' : '主控手动停止任务') : reason, {
      notify: false,
      actor,
    })
    return { task_id: record.id, status: record.status, stop_reason: record.stopReason }
  }

  reworkTaskByUser(args) {
    const record = this.getRecord(args?.task_id)
    const message = String(args?.message ?? args?.feedback ?? '').trim()
    if (!message) throw new Error('返工反馈不能为空：请写明需要修改的内容')
    if (record.status !== 'verifying') {
      throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，只有待核对（verifying）的任务可以返工`)
    }
    const result = this.requestRework(record, message, { source: 'user', actor: 'user' })
    return {
      task_id: record.id,
      status: record.status,
      round: result.round,
      stopped: result.stopped === true,
      note: result.stopped ? '返工次数已达上限，任务已停止' : `已排队返工（第 ${result.round} 轮）`,
    }
  }

  cancelTask(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    return this.cancelTaskRecord(record, 'coordinator')
  }

  cancelTaskByUser(args) {
    const record = this.getRecord(args?.task_id)
    return this.cancelTaskRecord(record, 'user')
  }

  cancelTaskRecord(record, actor = 'coordinator') {
    if (record.status === 'cancelled') return { task_id: record.id, status: 'cancelled' }
    if (record.status === 'closed') throw new Error(`任务 ${record.id} 已结案，无法取消`)
    if (!['queued', 'running', 'verifying', 'stopped', 'taken_over'].includes(record.status)) {
      throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，无法取消`)
    }
    const was = record.status
    this.setStatus(record, 'cancelled', { reason: 'cancel', actor })
    record.updatedAt = Date.now()
    record.queueReason = ''
    record.queuedAt = null
    record.pendingPrompt = ''
    record.resumeRequested = false
    this.removeRuntimeForTask(record, { cancel: was === 'running' })
    this.removePendingForTask(record.id, { suppressReports: true, reason: 'cancelled' })
    const space = this.spaces.get(record.spaceId)
    if (space) space.updatedAt = Date.now()
    this.recordActivity({
      type: 'task.cancelled',
      actor,
      spaceId: record.spaceId,
      taskId: record.id,
      title: `取消任务「${record.title}」`,
      detail: `原状态 ${was}`,
    })
    this.persist()
    this.schedulePump()
    this.log(`cancelled ${record.id} actor=${actor}`)
    return { task_id: record.id, status: 'cancelled' }
  }

  // ---------------------------------------------------------------------------
  // Independent read-only review
  // ---------------------------------------------------------------------------

  startReview(coordinator, args) {
    this.requireCoordinator(coordinator)
    const record = this.getRecord(args?.task_id)
    if (record.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话派发的任务')
    if (record.status !== 'verifying') {
      throw new Error(`任务 ${record.id} 当前状态为 ${record.status}，只有核对中（verifying）且已收到回报的任务可以派发独立复核`)
    }
    if (record.verification?.review?.status === 'running') {
      throw new Error(`任务 ${record.id} 已有复核正在进行（${record.verification.review.reviewId}）`)
    }
    if (!record.verification) record.verification = emptyVerification()
    const ver = record.verification
    const history = Array.isArray(ver.reviewHistory) ? [...ver.reviewHistory] : []
    if (ver.review && ver.review.status !== 'running') {
      if (!history.some((item) => item.reviewId === ver.review.reviewId)) history.push(ver.review)
      ver.reviewHistory = history.slice(-20)
    }
    const focus = typeof args?.focus === 'string' ? args.focus.trim() : ''
    const autoRework = args?.auto_rework === true
    const reviewId = `r-${randomUUID().slice(0, 8)}`
    const reviewSessionId = `session-${randomUUID()}`
    const now = Date.now()
    const review = {
      reviewId,
      status: 'running',
      round: record.round,
      reviewSessionId,
      summary: '',
      evidence: [],
      issues: [],
      rawReply: '',
      error: '',
      focus,
      autoRework,
      model: this.reviewModelLabel(),
      startedAt: now,
      finishedAt: null,
      delivered: false,
      deliveredAt: null,
      shouldDeliver: true,
      deliveryKey: `review:${record.id}:${record.round}:${reviewId}`,
    }
    ver.review = review
    record.updatedAt = now
    this.recordActivity({
      type: 'review.started',
      actor: 'coordinator',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `派发独立复核「${record.title}」第 ${record.round} 轮`,
      detail: [focus ? `重点：${focus}` : '', autoRework ? '不通过时自动返工' : '复核结果回报主控'].filter(Boolean).join(' · '),
    })
    this.persist()
    this.runReview(record, review).catch((err) => this.markReviewError(record, review, err))
    this.log(`review started ${record.id} ${reviewId} -> ${reviewSessionId}`)
    return {
      task_id: record.id,
      review_id: reviewId,
      session_id: reviewSessionId,
      status: 'running',
      model: review.model,
    }
  }

  async runReview(record, review) {
    if (this.disposed) return
    const presetId = await this.resolvePresetOrThrow(this.config.reviewPreset, '复核')
    const cwd = record.cwd || process.cwd()
    fs.mkdirSync(cwd, { recursive: true })
    let handle
    try {
      handle = await this.ctx.agents.create({
        sessionId: review.reviewSessionId,
        meta: { cwd, agentPreset: presetId },
        agentOptions: this.reviewAgentOptions(),
        setup: async (agentCtx) => this.mountPreset(agentCtx, presetId),
      })
    } catch (err) {
      throw new Error(`创建只读复核会话失败：${err?.message || err}`)
    }
    this.applyModelSelectionToAgent(handle.agent, this.currentReviewSelection())
    this.reviewRuntime.set(review.reviewId, { agent: handle.agent, handle, taskId: record.id, reviewId: review.reviewId })
    if (review.status !== 'running') return
    const prompt = buildReviewPrompt({
      record,
      checksResult: record.verification,
      focus: review.focus,
      deliverables: record.deliverables,
    })
    const startSeq = handle.agent.session.seq
    const followupMessage = userMessage(prompt)
    handle.agent.followup(followupMessage)
    this.flushAgentSession(handle.agent)
    await this.watchReviewTurn(record, review, handle.agent, startSeq, followupMessage?.id ?? '')
  }

  async recoverReview(record, review) {
    if (this.disposed) return
    const presetId = await this.resolvePresetOrThrow(this.config.reviewPreset, '复核')
    try {
      let agent = this.ctx.agents.get(review.reviewSessionId)
      if (!agent) {
        const handle = await this.ctx.agents.resume({
          resumeSessionId: review.reviewSessionId,
          agentOptions: this.reviewAgentOptions(),
          setup: async (agentCtx) => this.mountPreset(agentCtx, presetId),
        })
        this.reviewRuntime.set(review.reviewId, { agent: handle.agent, handle, taskId: record.id, reviewId: review.reviewId })
        agent = handle.agent
      } else {
        this.reviewRuntime.set(review.reviewId, { agent, handle: null, taskId: record.id, reviewId: review.reviewId, external: true })
      }
      if (review.status !== 'running') return
      review.model = this.reviewModelLabel()
      this.applyModelSelectionToAgent(agent, this.currentReviewSelection())
      this.persist()
      const continuation = 'dsh 在复核过程中重启了。请继续完成只读复核：检查相关交付物，并只输出原格式的一个 JSON 代码块作为结论。'
      const startSeq = agent.session.seq
      const followupMessage = userMessage(continuation)
      agent.followup(followupMessage)
      this.flushAgentSession(agent)
      await this.watchReviewTurn(record, review, agent, startSeq, followupMessage?.id ?? '')
    } catch (err) {
      this.markReviewError(record, review, new Error(`重启后恢复复核失败：${err?.message || err}`))
    }
  }

  async watchReviewTurn(record, review, agent, startSeq, messageId = '') {
    const deadline = Date.now() + this.config.reviewTimeoutMs
    try {
      for (;;) {
        if (this.disposed) return
        if (review.status !== 'running') return
        if (this.reviewRuntime.get(review.reviewId)?.agent !== agent) {
          this.markReviewError(record, review, new Error('复核会话已释放，复核中断'))
          return
        }
        const events = await agent.session.readEvents(startSeq)
        const turnInfo = findFollowupTurnInfo(events, messageId)
        const endEvent = targetTurnEndEvent(events, turnInfo)
        if (endEvent) {
          const assistantEvents = assistantEventsInTurn(events, turnInfo, endEvent)
          const lastAssistant = assistantEvents.length > 0 ? assistantEvents[assistantEvents.length - 1] : null
          const info = inspectAssistantEvent(lastAssistant)
          const reason = endEvent.data?.reason ?? null
          if (reason && reason.kind !== 'completed') {
            this.markReviewError(record, review, new Error(`复核会话未正常完成：${JSON.stringify(reason)}`))
            return
          }
          const reply = info.hasNonEmptyText ? info.text : ''
          this.completeReview(record, review, reply)
          return
        }
        if (Date.now() > deadline) {
          try {
            if (typeof agent.cancel === 'function') agent.cancel({ kind: 'user' }, { keepInbox: true })
          } catch (err) {
            this.warn(`cancel review ${review.reviewId} on timeout failed:`, err?.message || err)
          }
          this.markReviewError(record, review, new Error(`等待复核会话超时（${Math.round(this.config.reviewTimeoutMs / 1000)}s）`))
          return
        }
        await sleep(350)
      }
    } catch (err) {
      this.markReviewError(record, review, err)
    }
  }

  completeReview(record, review, reply) {
    if (review.status !== 'running') return
    const parsed = parseReviewReply(reply)
    const now = Date.now()
    review.status = parsed.status
    review.summary = parsed.summary
    review.evidence = parsed.evidence
    review.issues = parsed.status === 'passed' ? [] : parsed.issues
    review.rawReply = truncateText(parsed.rawReply, 4000)
    review.error = parsed.status === 'error' ? parsed.summary : ''
    review.finishedAt = now
    review.shouldDeliver = true
    const passed = parsed.status === 'passed'
    const failed = parsed.status === 'failed'
    this.recordActivity({
      type: 'review.completed',
      actor: 'assistant',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `独立复核${passed ? '通过' : failed ? '未通过' : '结果无法解析'}「${record.title}」`,
      detail: [review.summary, review.issues.length > 0 ? `问题：${review.issues.join('；')}` : ''].filter(Boolean).join(' · ').slice(0, 300),
    })

    if (failed && review.autoRework && record.status === 'verifying') {
      review.shouldDeliver = false
      const feedback = review.issues.length > 0 ? review.issues.join('\n') : review.summary
      if (record.reworkCount >= this.config.maxReworks) {
        this.stopTask(record, 'rework_limit', `返工次数已达上限（${this.config.maxReworks}），已停止任务并上报`, {
          notify: true,
          actor: 'system',
          issues: review.issues,
        })
      } else {
        this.requestRework(record, feedback, {
          source: 'auto_review',
          actor: 'system',
          issues: review.issues,
          reviewId: review.reviewId,
        })
      }
      this.persist()
      return
    }

    if (record.status === 'cancelled') {
      review.shouldDeliver = false
      review.delivered = true
      review.deliveredAt = now
      this.persist()
      return
    }
    this.persist()
    this.enqueueDelivery({
      key: review.deliveryKey,
      kind: 'review_result',
      taskId: record.id,
      round: review.round,
      reviewId: review.reviewId,
      text: this.formatReviewReport(record, review),
    })
  }

  markReviewError(record, review, err) {
    if (!review || review.status !== 'running') return
    const now = Date.now()
    const message = String(err?.message || err)
    review.status = 'error'
    review.summary = `复核失败：${message}`
    review.issues = [review.summary]
    review.error = message
    review.finishedAt = now
    review.shouldDeliver = record.status !== 'cancelled'
    review.deliveryKey = review.deliveryKey || `review:${record.id}:${review.round}:${review.reviewId}`
    this.recordActivity({
      type: 'review.error',
      actor: 'system',
      spaceId: record.spaceId,
      taskId: record.id,
      title: `独立复核执行失败「${record.title}」`,
      detail: oneLine(message, 200),
    })
    this.persist()
    if (review.shouldDeliver) {
      this.enqueueDelivery({
        key: review.deliveryKey,
        kind: 'review_result',
        taskId: record.id,
        round: review.round,
        reviewId: review.reviewId,
        text: this.formatReviewReport(record, review),
      })
    }
  }

  // ---------------------------------------------------------------------------
  // Memory ledger (corrections / constraints / open questions)
  // ---------------------------------------------------------------------------

  requireMemory(memoryId) {
    const id = String(memoryId ?? '').trim()
    const memory = this.memories.get(id)
    if (!memory) throw new Error(`未找到记忆条目：${id || '(空)'}（可用 memory_list 查看）`)
    return memory
  }

  memoryResult(memory) {
    const space = memory.spaceId ? this.spaces.get(memory.spaceId) : null
    return {
      memory_id: memory.id,
      type: memory.type,
      text: memory.text,
      status: memory.status,
      space_id: memory.spaceId,
      space_name: space?.name ?? '',
      note: memory.note,
      closed_note: memory.closedNote,
      created_at: new Date(memory.createdAt).toISOString(),
      updated_at: new Date(memory.updatedAt).toISOString(),
      closed_at: memory.closedAt ? new Date(memory.closedAt).toISOString() : '',
    }
  }

  addMemory(coordinator, args) {
    this.requireCoordinator(coordinator)
    const text = String(args?.text ?? args?.content ?? '').trim()
    if (!text) throw new Error('text 不能为空：请写明纠正、约束或待答问题的内容')
    const type = normalizeMemoryType(args?.type ?? args?.kind)
    if (!type) throw new Error('type 必须是 correction（纠正）/ constraint（约束）/ open_question（待答问题）')
    const spaceId = String(args?.space_id ?? '').trim()
    const space = spaceId ? this.requireSpace(spaceId) : null
    const now = Date.now()
    const memory = {
      id: `m-${randomUUID().slice(0, 8)}`,
      type,
      text,
      note: typeof args?.note === 'string' ? args.note.trim() : '',
      spaceId: space ? space.id : '',
      status: 'open',
      createdAt: now,
      updatedAt: now,
      closedAt: null,
      closedNote: '',
    }
    this.memories.set(memory.id, memory)
    this.recordActivity({
      type: 'memory.created',
      actor: 'coordinator',
      spaceId: memory.spaceId,
      title: `记入记忆账本（${memory.type === 'correction' ? '纠正' : memory.type === 'constraint' ? '约束' : '待答问题'}）`,
      detail: oneLine(text, 200),
    })
    this.persist()
    this.log(`memory added ${memory.id} type=${memory.type}`)
    return this.memoryResult(memory)
  }

  updateMemory(coordinator, args) {
    this.requireCoordinator(coordinator)
    const memory = this.requireMemory(args?.memory_id ?? args?.id)
    const changes = []
    if (args?.type !== undefined || args?.kind !== undefined) {
      const type = normalizeMemoryType(args?.type ?? args?.kind)
      if (!type) throw new Error('type 必须是 correction（纠正）/ constraint（约束）/ open_question（待答问题）')
      if (type !== memory.type) {
        memory.type = type
        changes.push('类型')
      }
    }
    if (args?.text !== undefined || args?.content !== undefined) {
      const text = String(args?.text ?? args?.content ?? '').trim()
      if (!text) throw new Error('text 不能为空')
      if (text !== memory.text) {
        memory.text = text
        changes.push('内容')
      }
    }
    if (args?.note !== undefined) {
      const note = String(args.note ?? '').trim()
      if (note !== memory.note) {
        memory.note = note
        changes.push('备注')
      }
    }
    if (args?.space_id !== undefined) {
      const spaceId = String(args.space_id ?? '').trim()
      if (spaceId && !this.spaces.has(spaceId)) this.requireSpace(spaceId)
      if (spaceId !== memory.spaceId) {
        memory.spaceId = spaceId
        changes.push('关联事项')
      }
    }
    if (changes.length === 0) return this.memoryResult(memory)
    memory.updatedAt = Date.now()
    this.recordActivity({
      type: 'memory.updated',
      actor: 'coordinator',
      spaceId: memory.spaceId,
      title: `更新记忆条目`,
      detail: `更新字段：${changes.join('、')} · ${oneLine(memory.text, 160)}`,
    })
    this.persist()
    return this.memoryResult(memory)
  }

  closeMemory(coordinator, args) {
    this.requireCoordinator(coordinator)
    const memory = this.requireMemory(args?.memory_id ?? args?.id)
    if (memory.status === 'closed') return this.memoryResult(memory)
    const now = Date.now()
    memory.status = 'closed'
    memory.closedAt = now
    memory.closedNote = typeof args?.note === 'string' ? args.note.trim() : (typeof args?.reason === 'string' ? args.reason.trim() : '')
    memory.updatedAt = now
    this.recordActivity({
      type: 'memory.closed',
      actor: 'coordinator',
      spaceId: memory.spaceId,
      title: `关闭记忆条目`,
      detail: [oneLine(memory.text, 160), memory.closedNote ? `说明：${memory.closedNote}` : ''].filter(Boolean).join(' · '),
    })
    this.persist()
    this.log(`memory closed ${memory.id}`)
    return this.memoryResult(memory)
  }

  listMemories(coordinator, args = {}) {
    this.requireCoordinator(coordinator)
    const type = args?.type !== undefined ? normalizeMemoryType(args?.type) : ''
    if (args?.type !== undefined && !type) throw new Error('type 必须是 correction / constraint / open_question')
    const status = typeof args?.status === 'string' ? args.status.trim() : ''
    if (status && !['open', 'closed'].includes(status)) throw new Error('status 只能是 open 或 closed')
    const spaceFilter = typeof args?.space_id === 'string' ? args.space_id.trim() : ''
    if (spaceFilter) this.requireSpace(spaceFilter)
    const memories = [...this.memories.values()]
      .filter((memory) => !type || memory.type === type)
      .filter((memory) => !status || memory.status === status)
      .filter((memory) => !spaceFilter || memory.spaceId === spaceFilter)
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .map((memory) => this.memoryResult(memory))
    return { memories }
  }

  // ---------------------------------------------------------------------------
  // Reminders & periodic tasks
  // ---------------------------------------------------------------------------

  parseScheduleTimestamp(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value > 1e12 ? value : value * 1000
    }
    if (typeof value === 'string' && value.trim() !== '') {
      const text = value.trim()
      const asNumber = Number(text)
      if (Number.isFinite(asNumber) && /^\d+(\.\d+)?$/.test(text)) {
        return asNumber > 1e12 ? asNumber : asNumber * 1000
      }
      const parsed = Date.parse(text)
      if (Number.isFinite(parsed)) return parsed
    }
    return null
  }

  reminderResult(reminder) {
    const space = reminder.spaceId ? this.spaces.get(reminder.spaceId) : null
    return {
      reminder_id: reminder.id,
      kind: reminder.kind,
      title: reminder.title,
      prompt: reminder.prompt,
      status: reminder.status,
      space_id: reminder.spaceId,
      space_name: space?.name ?? '',
      due_at: reminder.dueAt ? new Date(reminder.dueAt).toISOString() : '',
      next_run_at: reminder.nextRunAt ? new Date(reminder.nextRunAt).toISOString() : '',
      interval_seconds: reminder.kind === 'periodic' ? Math.round(reminder.intervalMs / 1000) : 0,
      fire_count: reminder.fireCount ?? 0,
      last_fired_at: reminder.lastFiredAt ? new Date(reminder.lastFiredAt).toISOString() : '',
      created_at: new Date(reminder.createdAt).toISOString(),
      updated_at: new Date(reminder.updatedAt).toISOString(),
    }
  }

  createReminder(coordinator, args) {
    this.requireCoordinator(coordinator)
    const titleRaw = String(args?.title ?? args?.name ?? '').trim()
    const prompt = String(args?.prompt ?? args?.message ?? args?.content ?? '').trim() || titleRaw
    if (!prompt) throw new Error('prompt 不能为空：请写明提醒/周期任务触发时要主控做什么')
    const title = titleRaw || prompt.replace(/\s+/g, ' ').slice(0, 40)
    const kindRaw = String(args?.kind ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
    const intervalSecondsRaw = args?.interval_seconds ?? args?.every_seconds
    const intervalMsRaw = args?.interval_ms
    let intervalMs = 0
    if (intervalMsRaw !== undefined && Number.isFinite(Number(intervalMsRaw)) && Number(intervalMsRaw) > 0) {
      intervalMs = Number(intervalMsRaw)
    } else if (intervalSecondsRaw !== undefined && Number.isFinite(Number(intervalSecondsRaw)) && Number(intervalSecondsRaw) > 0) {
      intervalMs = Math.round(Number(intervalSecondsRaw) * 1000)
    }
    let kind
    if (kindRaw === 'periodic' || kindRaw === 'recurring' || kindRaw === 'periodic_task' || kindRaw === '周期任务' || kindRaw === '周期') kind = 'periodic'
    else if (kindRaw === 'one_off' || kindRaw === 'once' || kindRaw === 'once_off' || kindRaw === 'reminder' || kindRaw === '定时提醒' || kindRaw === '一次性' || kindRaw === '提醒') kind = 'one_off'
    else if (!kindRaw && intervalMs > 0) kind = 'periodic'
    else if (!kindRaw) kind = 'one_off'
    else throw new Error('kind 必须是 one_off（一次性提醒）或 periodic（周期任务）')

    if (kind === 'periodic') {
      if (!intervalMs) throw new Error('周期任务必须提供 interval_seconds（或 interval_ms）')
      if (intervalMs < this.config.minReminderIntervalMs) {
        throw new Error(`周期任务间隔不能小于 ${this.config.minReminderIntervalMs / 1000} 秒`)
      }
    }

    const activeCount = [...this.reminders.values()].filter((item) => item.coordinatorId === coordinator.id && item.status === 'scheduled').length
    if (activeCount >= this.config.maxRemindersPerCoordinator) {
      throw new Error(`未完成提醒/周期任务已达上限 ${this.config.maxRemindersPerCoordinator}`)
    }
    const spaceId = String(args?.space_id ?? '').trim()
    const space = spaceId ? this.requireSpace(spaceId) : null
    const now = Date.now()
    let firstDue = null
    const delaySecondsRaw = args?.delay_seconds ?? args?.after_seconds
    const atRaw = args?.at ?? args?.due_at ?? args?.when ?? args?.start_at
    if (delaySecondsRaw !== undefined && delaySecondsRaw !== null && String(delaySecondsRaw) !== '') {
      const seconds = Number(delaySecondsRaw)
      if (!Number.isFinite(seconds) || seconds < 0) throw new Error('delay_seconds 必须是非负数字')
      firstDue = now + Math.round(seconds * 1000)
    } else if (atRaw !== undefined && atRaw !== null && String(atRaw) !== '') {
      firstDue = this.parseScheduleTimestamp(atRaw)
      if (!firstDue) throw new Error('无法解析时间，请使用 ISO 时间（如 2026-12-17T10:00:00+08:00）或 delay_seconds')
    }
    if (kind === 'one_off') {
      if (firstDue === null) throw new Error('一次性提醒必须提供 delay_seconds 或 at（ISO 时间）')
      if (firstDue <= now - 1000) throw new Error('提醒时间必须晚于当前时间')
      if (firstDue < now) firstDue = now
    } else if (firstDue === null) {
      firstDue = now + intervalMs
    } else if (firstDue <= now - 1000 && args?.delay_seconds === undefined && args?.after_seconds === undefined) {
      throw new Error('首次触发时间必须晚于当前时间')
    } else if (firstDue < now) {
      firstDue = now
    }

    const reminder = {
      id: `rem-${randomUUID().slice(0, 8)}`,
      kind,
      title,
      prompt,
      coordinatorId: coordinator.id,
      spaceId: space ? space.id : '',
      dueAt: firstDue,
      intervalMs: kind === 'periodic' ? intervalMs : 0,
      nextRunAt: firstDue,
      status: 'scheduled',
      lastFiredAt: null,
      fireCount: 0,
      lastDeliveryKey: '',
      lastDeliveredAt: null,
      deliveryCount: 0,
      createdAt: now,
      updatedAt: now,
      cancelledAt: null,
      cancelReason: '',
    }
    this.reminders.set(reminder.id, reminder)
    this.recordActivity({
      type: 'reminder.scheduled',
      actor: 'coordinator',
      spaceId: reminder.spaceId,
      title: `${kind === 'periodic' ? '设置周期任务' : '设置定时提醒'}「${reminder.title}」`,
      detail: [
        kind === 'periodic' ? `每 ${Math.round(intervalMs / 1000)} 秒` : '一次性',
        `首次触发 ${new Date(firstDue).toISOString()}`,
        oneLine(prompt, 140),
      ].join(' · '),
    })
    this.persist()
    this.scheduleReminderTimer(reminder)
    this.log(`reminder created ${reminder.id} kind=${kind} next=${new Date(firstDue).toISOString()}`)
    return this.reminderResult(reminder)
  }

  listReminders(coordinator, args = {}) {
    this.requireCoordinator(coordinator)
    const status = typeof args?.status === 'string' ? args.status.trim() : ''
    const reminders = [...this.reminders.values()]
      .filter((item) => item.coordinatorId === coordinator.id)
      .filter((item) => !status || item.status === status)
      .sort((left, right) => {
        const a = left.nextRunAt ?? Number.MAX_SAFE_INTEGER
        const b = right.nextRunAt ?? Number.MAX_SAFE_INTEGER
        if (a !== b) return a - b
        return right.createdAt - left.createdAt
      })
      .map((item) => this.reminderResult(item))
    return { reminders }
  }

  cancelReminder(coordinator, args) {
    this.requireCoordinator(coordinator)
    const id = String(args?.reminder_id ?? args?.id ?? '').trim()
    const reminder = this.reminders.get(id)
    if (!reminder) throw new Error(`未找到提醒：${id || '(空)'}（可用 schedule_list 查看）`)
    if (reminder.coordinatorId !== coordinator.id) throw new Error('只能操作本主控会话创建的提醒/周期任务')
    if (reminder.status === 'done' || reminder.status === 'cancelled') return this.reminderResult(reminder)
    const now = Date.now()
    reminder.status = 'cancelled'
    reminder.nextRunAt = null
    reminder.cancelledAt = now
    reminder.cancelReason = typeof args?.reason === 'string' ? args.reason.trim() : ''
    reminder.updatedAt = now
    this.clearReminderTimer(reminder.id)
    const before = this.pendingDeliveries.length
    this.pendingDeliveries = this.pendingDeliveries.filter((item) => item.reminderId !== reminder.id)
    if (before !== this.pendingDeliveries.length) {
      const normalized = this.pendingDeliveries.map((item) => ({ ...item }))
      this.pendingDeliveries = normalized
    }
    this.recordActivity({
      type: 'reminder.cancelled',
      actor: 'coordinator',
      spaceId: reminder.spaceId,
      title: `取消${reminder.kind === 'periodic' ? '周期任务' : '定时提醒'}「${reminder.title}」`,
      detail: reminder.cancelReason || '已取消',
    })
    this.persist()
    this.log(`reminder cancelled ${reminder.id}`)
    return this.reminderResult(reminder)
  }

  clearReminderTimer(reminderId) {
    const timer = this.reminderTimers.get(reminderId)
    if (timer !== undefined) {
      clearTimeout(timer)
      this.reminderTimers.delete(reminderId)
    }
  }

  scheduleReminderTimer(reminder) {
    if (this.disposed || !reminder) return
    this.clearReminderTimer(reminder.id)
    if (reminder.status !== 'scheduled' || !Number.isFinite(reminder.nextRunAt)) return
    const delay = Math.max(0, reminder.nextRunAt - Date.now())
    const chunk = Math.min(delay, 2147483000)
    const timer = setTimeout(() => {
      this.reminderTimers.delete(reminder.id)
      this.fireReminder(reminder.id).catch((err) => this.warn(`fire reminder ${reminder.id} failed:`, err?.message || err))
    }, chunk)
    if (typeof timer.unref === 'function') timer.unref()
    this.reminderTimers.set(reminder.id, timer)
  }

  scheduleAllReminderTimers() {
    for (const reminder of this.reminders.values()) {
      if (reminder.status === 'scheduled' && Number.isFinite(reminder.nextRunAt)) this.scheduleReminderTimer(reminder)
    }
  }

  formatReminderReport(reminder, scheduledFor, key) {
    const kindLabel = reminder.kind === 'periodic' ? '周期任务' : '定时提醒'
    const space = reminder.spaceId ? this.spaces.get(reminder.spaceId) : null
    const lines = [
      `[${kindLabel}]`,
      `交付键: ${key}`,
      `reminder_id: ${reminder.id}`,
      `标题: ${reminder.title}`,
      space ? `所属事项: ${space.name}（${space.id}）` : null,
      `计划触发时间: ${new Date(scheduledFor).toISOString()}`,
      `触发次数: ${reminder.fireCount}${reminder.kind === 'periodic' ? ` · 间隔 ${Math.round(reminder.intervalMs / 1000)} 秒` : ''}`,
      reminder.kind === 'periodic' ? `下次触发: ${reminder.nextRunAt ? new Date(reminder.nextRunAt).toISOString() : '(无)'}` : null,
      '',
      '提醒内容:',
      reminder.prompt,
      '',
      reminder.kind === 'periodic'
        ? '这是周期任务到点触发的新一轮消息。请按提醒内容继续推进并处理；如不再需要可用 schedule_cancel 取消。'
        : '这是定时提醒到点触发的新一轮消息。请按提醒内容处理；如需后续可用 schedule_create 继续设置。',
    ]
    return lines.filter(Boolean).join('\n')
  }

  async fireReminder(reminderId) {
    const reminder = this.reminders.get(reminderId)
    if (!reminder || reminder.status !== 'scheduled' || !Number.isFinite(reminder.nextRunAt)) return
    const now = Date.now()
    if (reminder.nextRunAt > now + 750) {
      this.scheduleReminderTimer(reminder)
      return
    }
    const scheduledFor = reminder.nextRunAt
    reminder.fireCount = (reminder.fireCount ?? 0) + 1
    reminder.lastFiredAt = now
    reminder.updatedAt = now
    if (reminder.kind === 'periodic') {
      const interval = Math.max(this.config.minReminderIntervalMs, reminder.intervalMs || this.config.minReminderIntervalMs)
      let next = scheduledFor + interval
      if (next <= now) {
        const jumps = Math.ceil((now - next + 1) / interval)
        next += jumps * interval
      }
      reminder.nextRunAt = next
    } else {
      reminder.status = 'done'
      reminder.nextRunAt = null
    }
    const key = `reminder:${reminder.id}:${scheduledFor}`
    reminder.lastDeliveryKey = key
    const space = reminder.spaceId ? this.spaces.get(reminder.spaceId) : null
    this.recordActivity({
      type: 'reminder.fired',
      actor: 'system',
      spaceId: reminder.spaceId,
      title: `${reminder.kind === 'periodic' ? '周期任务' : '定时提醒'}到点触发「${reminder.title}」`,
      detail: [space ? `事项「${space.name}」` : '', `第 ${reminder.fireCount} 次`, oneLine(reminder.prompt, 140)].filter(Boolean).join(' · '),
    })
    this.persist()
    this.enqueueDelivery({
      key,
      kind: reminder.kind === 'periodic' ? 'periodic_task' : 'reminder',
      coordinatorId: reminder.coordinatorId,
      reminderId: reminder.id,
      taskId: '',
      round: 0,
      text: this.formatReminderReport(reminder, scheduledFor, key),
    })
    if (reminder.kind === 'periodic' && reminder.status === 'scheduled') {
      this.scheduleReminderTimer(reminder)
    }
    this.log(`fired reminder ${reminder.id} kind=${reminder.kind} fire=${reminder.fireCount} next=${reminder.nextRunAt ? new Date(reminder.nextRunAt).toISOString() : 'none'}`)
  }

  // ---------------------------------------------------------------------------
  // Agent events & startup recovery
  // ---------------------------------------------------------------------------

  scheduleStartupRecovery(delay) {
    if (this.disposed) return
    if (this.startupTimer !== null) return
    this.startupTimer = setTimeout(() => {
      this.startupTimer = null
      this.startupRecovery().catch((err) => this.warn('startup recovery failed:', err?.message || err))
    }, Math.max(0, delay))
  }

  async startupRecovery(attempt = 0) {
    if (this.disposed) return
    this.scheduleAllReminderTimers()
    // Wait until the agent-loop factory is installed before resuming sessions.
    try {
      this.ctx.agents.requireFactory?.()
    } catch (err) {
      if (attempt < 40) {
        this.scheduleStartupRecovery(300)
        return
      }
      this.warn('startup recovery postponed: agent factory unavailable:', err?.message || err)
      return
    }

    let changed = false
    for (const record of this.tasks.values()) {
      if (record.status === 'verifying') {
        const review = record.verification?.review
        if (review && review.status === 'running') {
          // Resume the read-only review session; errors are delivered as review results.
          this.recoverReview(record, review).catch((err) => this.markReviewError(record, review, err))
          changed = true
        }
      }
    }
    if (changed) this.persist()
    this.ensurePendingDeliveries()
    this.schedulePump()
    this.scheduleDeliveryFlush(0)
  }

  handleAgentDisposed(agentId) {
    if (this.disposed) return
    // Review sessions
    for (const [reviewId, runtime] of [...this.reviewRuntime.entries()]) {
      if (String(runtime.agent?.id) !== agentId) continue
      this.reviewRuntime.delete(reviewId)
      const record = this.tasks.get(runtime.taskId)
      const review = record?.verification?.review
      if (record && review && review.reviewId === reviewId && review.status === 'running') {
        this.markReviewError(record, review, new Error('复核会话已关闭，复核中断'))
      }
    }
    // Task sessions
    for (const record of this.tasks.values()) {
      if (record.taskSessionId !== agentId) continue
      const runtime = this.runtime.get(record.id)
      if (!runtime || String(runtime.agent?.id) !== agentId) continue
      this.runtime.delete(record.id)
      if (record.status === 'running') {
        const round = record.round
        this.finishRound(record, round, {
          status: 'failed',
          reply: '',
          error: '执行会话已释放，任务中断',
          reason: null,
          failureType: 'model_error',
        })
      }
    }
  }

  // ---------------------------------------------------------------------------
  // HTTP API & snapshots
  // ---------------------------------------------------------------------------

  handleAction(body) {
    const action = String(body?.action ?? '').trim()
    switch (action) {
      case 'space_create':
        return this.createSpaceByUser(body)
      case 'space_update':
        return this.updateSpaceByUser(body)
      case 'context_save':
        return this.writeSpaceContextByUser({ space_id: body?.space_id, content: body?.content, updates: body?.updates })
      case 'task_stop':
        return this.stopTaskByUser(body)
      case 'task_cancel':
        return this.cancelTaskByUser(body)
      case 'task_resume':
        return this.resumeTaskByUser(body)
      case 'task_rework':
        return this.reworkTaskByUser(body)
      case 'task_complete':
        return this.completeTaskByUser(body)
      case 'bunny_ensure':
        return this.bunnyEnsure()
      case 'bunny_set_main_model':
        return this.setBunnyMainModelByUser(body)
      case 'bunny_set_task_model':
        return this.setBunnyTaskModelByUser(body)
      case 'bunny_clear_task_model':
        return this.clearBunnyTaskModelByUser(body)
      case 'task_session_set_model':
        return this.setTaskSessionModelByUser(body)
      default:
        throw new Error(`未知写操作：${action || '(空)'}（支持 space_create / space_update / context_save / task_stop / task_cancel / task_resume / task_rework / task_complete / bunny_ensure / bunny_set_main_model / bunny_set_task_model / bunny_clear_task_model / task_session_set_model）`)
    }
  }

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
        const count = taskCounts.get(space.id) ?? { total: 0, running: 0, awaiting: 0, queued: 0 }
        return {
          ...this.serializableSpace(space),
          taskCount: count.total,
          runningCount: count.running,
          awaitingCount: count.awaiting,
          queuedCount: count.queued,
          sections: parseContextSections(contextMd),
          contextContent: contextMd,
          contextPath: this.contextFilePath(space),
        }
      })
    const spaceNameOf = (spaceId) => this.spaces.get(spaceId)?.name ?? ''
    const memories = [...this.memories.values()]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .map((memory) => ({
        ...this.serializableMemory(memory),
        spaceName: spaceNameOf(memory.spaceId),
      }))
    const reminders = [...this.reminders.values()]
      .sort((left, right) => {
        const a = left.nextRunAt ?? Number.MAX_SAFE_INTEGER
        const b = right.nextRunAt ?? Number.MAX_SAFE_INTEGER
        if (a !== b) return a - b
        return right.createdAt - left.createdAt
      })
      .map((reminder) => ({
        ...this.serializableReminder(reminder),
        spaceName: spaceNameOf(reminder.spaceId),
      }))
    const all = [...this.tasks.values()]
    const summary = {
      spaces: this.spaces.size,
      tasks: all.length,
      queued: all.filter((task) => task.status === 'queued').length,
      running: all.filter((task) => task.status === 'running').length,
      verifying: all.filter((task) => task.status === 'verifying').length,
      awaitingClose: all.filter((task) => task.status === 'verifying').length,
      closed: all.filter((task) => task.status === 'closed').length,
      stopped: all.filter((task) => task.status === 'stopped').length,
      cancelled: all.filter((task) => task.status === 'cancelled').length,
      takenOver: all.filter((task) => task.status === 'taken_over').length,
      interrupted: 0,
      memories: memories.length,
      openMemories: memories.filter((memory) => memory.status === 'open').length,
      reminders: reminders.length,
      scheduledReminders: reminders.filter((reminder) => reminder.status === 'scheduled').length,
    }
    return {
      apiVersion: 2,
      generatedAt: Date.now(),
      bunny: this.bunny
        ? { sessionId: this.bunny.sessionId, createdAt: this.bunny.createdAt, updatedAt: this.bunny.updatedAt }
        : null,
      spaces,
      tasks,
      memories,
      reminders,
      activity: this.activity.slice(0, 200).map((entry) => ({ ...entry })),
      summary,
      pendingDeliveries: this.pendingDeliveries.map((item) => ({
        key: item.key,
        kind: item.kind,
        taskId: item.taskId,
        reminderId: item.reminderId,
        round: item.round,
        createdAt: item.createdAt,
        queuedWhileBusy: item.queuedWhileBusy,
        attempts: item.attempts,
      })),
    }
  }

  readRequestBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
      const chunks = []
      let size = 0
      let tooLarge = false
      req.on('data', (chunk) => {
        size += chunk.length
        if (size > maxBytes) {
          tooLarge = true
          reject(new Error(`请求体过大（上限 ${maxBytes} 字节）`))
          return
        }
        chunks.push(chunk)
      })
      req.on('end', () => {
        if (!tooLarge) resolve(Buffer.concat(chunks).toString('utf8'))
      })
      req.on('error', (err) => reject(err))
    })
  }

  async handleHttp(req, res) {
    const sendJson = (status, payload) => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(JSON.stringify(payload))
    }
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (url.pathname === '/api/dsh-plugin-dispatch/actions') {
        if (req.method !== 'POST') {
          sendJson(405, { ok: false, error: 'method not allowed: POST required' })
          return
        }
        const raw = await this.readRequestBody(req, 1024 * 1024)
        let body
        try {
          body = raw ? JSON.parse(raw) : {}
        } catch {
          throw new Error('请求体必须是合法 JSON')
        }
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          throw new Error('请求体必须是 JSON 对象')
        }
        const result = await this.handleAction(body)
        sendJson(200, { ok: true, action: String(body.action ?? ''), result })
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(405, { ok: false, error: 'method not allowed' })
        return
      }
      let body
      if (url.pathname === '/api/dsh-plugin-dispatch/bunny') {
        body = JSON.stringify({ ok: true, ...this.bunnySnapshot() })
      } else if (url.pathname === '/api/dsh-plugin-dispatch/bunny-settings') {
        body = JSON.stringify({ ok: true, ...(await this.bunnySettingsSnapshot()) })
      } else if (url.pathname === '/api/dsh-plugin-dispatch/workbench') {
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
      const message = String(err?.message || err)
      const status = message.startsWith('未找到') ? 404 : 400
      try {
        sendJson(status, { ok: false, error: message })
      } catch {}
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.startupTimer !== null) {
      clearTimeout(this.startupTimer)
      this.startupTimer = null
    }
    if (this.pumpTimer !== null) {
      clearTimeout(this.pumpTimer)
      this.pumpTimer = null
    }
    if (this.deliveryTimer !== null) {
      clearTimeout(this.deliveryTimer)
      this.deliveryTimer = null
    }
    for (const timer of this.reminderTimers.values()) clearTimeout(timer)
    this.reminderTimers.clear()
    // Running tasks stay "running" in the persisted state so the next process
    // can resume them (see loadState/startupRecovery).
    this.persist()
  }
}
