/**
 * dsh-plugin-dispatch browser half (lazy-CJS bundle, no build step).
 *
 * Uses the native dsh Session panel activity mechanism: tasks dispatched by the
 * current coordinator session are listed as an activity section ("调度任务")
 * and each row expands into the native content slot showing the instruction,
 * each round's report, the coordinator's closure conclusion, and a button to
 * open the independent task session.
 */
(function () {
var CSS = [
  '.dshDsp_panel{display:flex;flex-direction:column;gap:10px;padding:0 6px 8px 30px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dshDsp_meta{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_section{display:flex;flex-direction:column;gap:4px;min-width:0}',
  '.dshDsp_label{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_text{margin:0;color:var(--dsw-alias-label-secondary);white-space:pre-wrap}',
  '.dshDsp_report{display:flex;flex-direction:column;gap:3px;min-width:0;padding-left:8px;border-left:2px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_reportHead{display:flex;flex-wrap:wrap;gap:4px 8px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_reportBody{margin:0;padding:6px 8px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-markdown-code-block);color:var(--dsw-alias-label-primary);font:var(--dsw-font-markdown-code-block-small);line-height:18px;white-space:pre-wrap;word-break:break-word}',
  '.dshDsp_note{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_queued{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_error{margin:0;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap}',
  '.dshDsp_actions{display:flex;flex-wrap:wrap;gap:8px}',
  '.dshDsp_button{display:inline-flex;align-items:center;height:24px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer}',
  '.dshDsp_button:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_button:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
].join('')

window.__ModuleLoader__.load({
  id: 'dsh-plugin-dispatch',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')
    var h = React.createElement

    var NS = 'dispatch'
    var POLL_MS = 1500
    var API_PATH = 'api/dsh-plugin-dispatch/tasks'
    var EMPTY = Object.freeze([])

    var zh = {
      'section.title': '调度任务',
      'status.running': '执行中',
      'status.completed': '已回报 · 待结案',
      'status.failed': '执行失败',
      'status.closed': '已结案',
      'status.cancelled': '已取消',
      'status.interrupted': '已中断（重启）',
      'hover.model': '模型：{model}',
      'hover.session': '执行会话：{session}',
      'hover.reply': '最新回报：{reply}',
      'hover.conclusion': '结案：{conclusion}',
      'hover.error': '错误：{error}',
      'meta.status': '状态：{status}',
      'meta.model': '模型：{model}',
      'meta.effort': 'effort={effort}',
      'meta.round': '轮次：{round}',
      'meta.session': '任务会话：{session}',
      'section.instruction': '任务指令',
      'section.doneWhen': '完成标准',
      'section.reports': '任务回报',
      'section.summary': '结案摘要',
      'report.head': '第 {round} 轮 · {status}',
      'report.status.completed': '执行完成',
      'report.status.failed': '执行失败',
      'report.pending': '等待主控上线后投递',
      'report.busyQueued': '主控正忙，已排队',
      'report.empty': '（无文本回报）',
      'summary.closed': '主控已结案。',
      'note.running': '任务执行结束后会自动回报主控，并作为新一轮消息唤醒主控核对。',
      'action.openSession': '打开任务会话',
    }

    var en = {
      'section.title': 'Dispatched tasks',
      'status.running': 'running',
      'status.completed': 'reported · awaiting close',
      'status.failed': 'failed',
      'status.closed': 'closed',
      'status.cancelled': 'cancelled',
      'status.interrupted': 'interrupted (restart)',
      'hover.model': 'Model: {model}',
      'hover.session': 'Task session: {session}',
      'hover.reply': 'Latest report: {reply}',
      'hover.conclusion': 'Conclusion: {conclusion}',
      'hover.error': 'Error: {error}',
      'meta.status': 'Status: {status}',
      'meta.model': 'Model: {model}',
      'meta.effort': 'effort={effort}',
      'meta.round': 'Round: {round}',
      'meta.session': 'Task session: {session}',
      'section.instruction': 'Instruction',
      'section.doneWhen': 'Done when',
      'section.reports': 'Reports',
      'section.summary': 'Conclusion',
      'report.head': 'Round {round} · {status}',
      'report.status.completed': 'completed',
      'report.status.failed': 'failed',
      'report.pending': 'queued until the coordinator is online',
      'report.busyQueued': 'coordinator busy, queued',
      'report.empty': '(no text reply)',
      'summary.closed': 'Closed by the coordinator.',
      'note.running': 'The report is delivered to the coordinator as a new turn when the task finishes.',
      'action.openSession': 'Open task session',
    }

    var inject = ['slots', 'locale']

    function statusLabel(status, t) {
      switch (status) {
        case 'running': return t('status.running')
        case 'completed': return t('status.completed')
        case 'failed': return t('status.failed')
        case 'closed': return t('status.closed')
        case 'cancelled': return t('status.cancelled')
        case 'interrupted': return t('status.interrupted')
        default: return String(status || '')
      }
    }

    function reportStatusLabel(status, t) {
      if (status === 'completed') return t('report.status.completed')
      if (status === 'failed') return t('report.status.failed')
      return statusLabel(status, t)
    }

    function activityStatus(status) {
      switch (status) {
        case 'running': return 'running'
        case 'completed': return 'done'
        case 'closed': return 'done'
        case 'failed': return 'failed'
        case 'cancelled': return 'canceled'
        case 'interrupted': return 'canceled'
        default: return 'inactive'
      }
    }

    function oneLine(value, max) {
      var text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
      if (text.length <= max) return text
      return text.slice(0, max - 1) + '…'
    }

    function formatTime(ms) {
      if (!Number.isFinite(ms)) return ''
      try {
        var date = new Date(ms)
        var now = new Date()
        var sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
        if (sameDay) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
        return date.toLocaleString([], { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      } catch (err) {
        return ''
      }
    }

    function createStore() {
      var entries = new Map()
      var disposed = false

      function entryOf(key) {
        var entry = entries.get(key)
        if (!entry) {
          entry = { tasks: EMPTY, listeners: new Set(), refs: 0, timer: null, loading: false, lastJson: '' }
          entries.set(key, entry)
        }
        return entry
      }

      function poll(key) {
        var entry = entries.get(key)
        if (!entry || entry.loading || disposed) return
        entry.loading = true
        var url = API_PATH + '?sessionId=' + encodeURIComponent(key)
        fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status)
            return response.json()
          })
          .then(function (data) {
            if (disposed) return
            var tasks = data && Array.isArray(data.tasks) ? data.tasks : []
            var json = JSON.stringify(tasks)
            if (json === entry.lastJson) return
            entry.lastJson = json
            entry.tasks = Object.freeze(tasks)
            var listeners = Array.from(entry.listeners)
            for (var i = 0; i < listeners.length; i++) {
              try { listeners[i]() } catch (err) { console.error('[dsh-plugin-dispatch] listener failed', err) }
            }
          })
          .catch(function () {
            // Transient host/network failures keep the last delivered snapshot.
          })
          .then(function () {
            entry.loading = false
          })
      }

      function acquire(key) {
        var entry = entryOf(key)
        entry.refs += 1
        if (entry.refs === 1 && entry.timer === null) {
          poll(key)
          entry.timer = setInterval(function () { poll(key) }, POLL_MS)
        }
        return entry
      }

      function release(entry) {
        entry.refs -= 1
        if (entry.refs <= 0) {
          entry.refs = 0
          if (entry.timer !== null) {
            clearInterval(entry.timer)
            entry.timer = null
          }
        }
      }

      return {
        watch: function (key, listener) {
          var entry = entryOf(key)
          entry.listeners.add(listener)
          acquire(key)
          var active = true
          return function () {
            if (!active) return
            active = false
            entry.listeners.delete(listener)
            release(entry)
          }
        },
        getTasks: function (key) {
          var entry = entries.get(key)
          return entry ? entry.tasks : EMPTY
        },
        dispose: function () {
          disposed = true
          entries.forEach(function (entry) {
            if (entry.timer !== null) clearInterval(entry.timer)
            entry.timer = null
            entry.listeners.clear()
          })
          entries.clear()
        },
      }
    }

    function toActivityItem(task, t) {
      var live = task.status === 'running'
      var reports = Array.isArray(task.reports) ? task.reports : []
      var lastReport = reports.length > 0 ? reports[reports.length - 1] : null
      var modelText = String(task.model || '')
      if (task.reasoningEffort) modelText += ' · ' + t('meta.effort', { effort: task.reasoningEffort })
      var lines = []
      if (modelText) lines.push(t('hover.model', { model: modelText }))
      if (task.taskSessionId) lines.push(t('hover.session', { session: task.taskSessionId }))
      if (lastReport && lastReport.reply) lines.push(t('hover.reply', { reply: oneLine(lastReport.reply, 140) }))
      if (task.conclusion) lines.push(t('hover.conclusion', { conclusion: oneLine(task.conclusion, 140) }))
      if (task.error) lines.push(t('hover.error', { error: oneLine(task.error, 140) }))
      return {
        id: task.id,
        status: activityStatus(task.status),
        text: task.title || task.id,
        time: live ? (task.createdAt || task.updatedAt) : (task.updatedAt || task.createdAt),
        weight: task.status === 'closed' || task.status === 'cancelled' || task.status === 'interrupted' ? 0 : 1,
        action: { kind: 'expand' },
        details: {
          title: task.title || task.id,
          statusText: statusLabel(task.status, t),
          description: lines,
        },
      }
    }

    function TaskDetailPanel(props) {
      var sessionId = String(props.sessionId)
      var itemId = props.itemId
      var t = props.t
      var readTasks = props.readTasks
      var watchTasks = props.watchTasks
      var openSession = props.openSession
      var state = React.useState(function () { return readTasks(sessionId) })
      var tasks = state[0]
      var setTasks = state[1]

      React.useEffect(function () {
        var active = true
        setTasks(readTasks(sessionId))
        var off = watchTasks(sessionId, function () {
          if (active) setTasks(readTasks(sessionId))
        })
        return function () {
          active = false
          off()
        }
      }, [sessionId, readTasks, watchTasks])

      var task = null
      for (var i = 0; i < tasks.length; i++) {
        if (tasks[i] && tasks[i].id === itemId) { task = tasks[i]; break }
      }
      if (!task) return null

      var modelText = String(task.model || '')
      if (task.reasoningEffort) modelText += ' · ' + t('meta.effort', { effort: task.reasoningEffort })
      var children = []

      children.push(h('div', { key: 'meta', className: 'dshDsp_meta' },
        h('span', null, t('meta.status', { status: statusLabel(task.status, t) })),
        modelText ? h('span', null, t('meta.model', { model: modelText })) : null,
        h('span', null, t('meta.round', { round: task.round || 1 })),
        task.taskSessionId ? h('span', null, t('meta.session', { session: task.taskSessionId })) : null,
      ))

      if (task.content) {
        children.push(h('div', { key: 'instruction', className: 'dshDsp_section' },
          h('div', { className: 'dshDsp_label' }, t('section.instruction')),
          h('p', { className: 'dshDsp_text' }, task.content),
        ))
      }

      if (task.doneWhen) {
        children.push(h('div', { key: 'doneWhen', className: 'dshDsp_section' },
          h('div', { className: 'dshDsp_label' }, t('section.doneWhen')),
          h('p', { className: 'dshDsp_text' }, task.doneWhen),
        ))
      }

      var reports = Array.isArray(task.reports) ? task.reports : []
      if (reports.length > 0) {
        var reportNodes = reports.map(function (report, index) {
          var headChildren = [
            h('span', { key: 'head' }, t('report.head', {
              round: report.round || (index + 1),
              status: reportStatusLabel(report.status, t),
            })),
            report.delivered === false
              ? h('span', { key: 'pending', className: 'dshDsp_queued' }, t('report.pending'))
              : (report.queuedWhileBusy ? h('span', { key: 'queued', className: 'dshDsp_queued' }, t('report.busyQueued')) : null),
            report.at ? h('span', { key: 'time' }, formatTime(report.at)) : null,
          ]
          return h('div', { key: 'report-' + index, className: 'dshDsp_report' },
            h('div', { className: 'dshDsp_reportHead' }, headChildren),
            report.error ? h('p', { className: 'dshDsp_error' }, report.error) : null,
            h('p', { className: 'dshDsp_reportBody' }, report.reply || t('report.empty')),
          )
        })
        children.push(h('div', { key: 'reports', className: 'dshDsp_section' },
          h('div', { className: 'dshDsp_label' }, t('section.reports')),
          reportNodes,
        ))
      }

      if (task.status === 'closed' || task.conclusion) {
        children.push(h('div', { key: 'summary', className: 'dshDsp_section' },
          h('div', { className: 'dshDsp_label' }, t('section.summary')),
          h('p', { className: 'dshDsp_text' }, task.conclusion || t('summary.closed')),
        ))
      }

      if (task.status === 'running') {
        children.push(h('p', { key: 'running', className: 'dshDsp_note' }, t('note.running')))
      }
      if (task.error) {
        children.push(h('p', { key: 'error', className: 'dshDsp_error' }, task.error))
      }
      if (task.reportError) {
        children.push(h('p', { key: 'reportError', className: 'dshDsp_error' }, task.reportError))
      }

      if (task.taskSessionId) {
        children.push(h('div', { key: 'actions', className: 'dshDsp_actions' },
          h('button', {
            type: 'button',
            className: 'dshDsp_button',
            'data-dispatch-open-session': task.taskSessionId,
            onClick: function () { openSession(task.taskSessionId) },
          }, t('action.openSession')),
        ))
      }

      return h('div', {
        className: 'dshDsp_panel',
        'data-dispatch-task': task.id,
        'data-dispatch-status': task.status,
      }, children)
    }

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en })
      }, 'dsh-plugin-dispatch: dictionaries')
      var t = ctx.locale.bind(NS)
      var store = createStore()
      ctx.effect(function () {
        return function () { store.dispose() }
      }, 'dsh-plugin-dispatch: store')

      ctx.inject(['sessionPanelActivities'], function (scope) {
        scope.effect(function () {
          return scope.sessionPanelActivities.register({
            id: 'dispatch-tasks',
            // After change requests (100), subagents (200), sidechat (220),
            // shared tasks (250); before background jobs (300).
            order: 260,
            title: function () { return t('section.title') },
            observe: function (sessionId) {
              var key = String(sessionId)
              var cachedTasks
              var cachedRevision = -1
              var cachedItems = EMPTY
              return {
                getSnapshot: function () {
                  var tasks = store.getTasks(key)
                  var revision = ctx.locale.getSnapshot().revision
                  if (tasks !== cachedTasks || revision !== cachedRevision) {
                    cachedTasks = tasks
                    cachedRevision = revision
                    cachedItems = tasks.map(function (task) { return toActivityItem(task, t) })
                  }
                  return cachedItems
                },
                subscribe: function (listener) {
                  var offStore = store.watch(key, listener)
                  var offLocale = ctx.locale.subscribe(listener)
                  return function () {
                    offStore()
                    offLocale()
                  }
                },
              }
            },
          })
        }, 'dsh-plugin-dispatch: activity')
      })

      var injected = {
        readTasks: function (sessionId) { return store.getTasks(String(sessionId)) },
        watchTasks: function (sessionId, listener) { return store.watch(String(sessionId), listener) },
        openSession: function (sessionId) {
          var workspace = ctx.get('uiWorkspace')
          if (!workspace || typeof workspace.openSession !== 'function') return
          try {
            workspace.openSession(sessionId)
          } catch (err) {
            console.error('[dsh-plugin-dispatch] openSession failed', err)
          }
        },
      }

      ctx.slots.inject('conversation.session.panel.activity.item.content', function () {
        return ctx.slots.register({
          name: 'conversation.session.panel.activity.item.content',
          key: 'dispatch-tasks',
          locale: NS,
          inject: function () { return injected },
        }, TaskDetailPanel)
      })
    }


    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
  meta: function () {
    return {
      stylesheets: {
        'lib/dispatch.css': {
          text: function () { return CSS },
        },
      },
    }
  },
})

})()
