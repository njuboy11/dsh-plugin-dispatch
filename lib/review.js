/**
 * Read-only review helpers (Batch 2).
 *
 * The reviewer runs in its own session under the `reviewer` preset, which only
 * exposes read/read_image (disabled by default) and search tools. The prompt
 * asks for a single JSON object so the host can store a structured verdict.
 */

export function truncateText(value, max) {
  const text = String(value ?? '')
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 24))}\n…(已截断 ${text.length - max} 字符)`
}

export function buildReviewPrompt({ record, checksResult, focus, deliverables }) {
  const lines = [
    '你是独立的只读复核会话。请检查交付物与任务目标是否满足要求，并给出复核结论。',
    '你只有只读工具（读取文件、列出/搜索文件），不能修改任何文件，也不要尝试执行命令或写操作。',
    '',
    `任务 ID：${record.id}`,
    `任务标题：${record.title}`,
    `任务内容：${record.content}`,
  ]
  if (record.doneWhen) lines.push(`完成标准：${record.doneWhen}`)
  if (record.cwd) lines.push(`工作目录：${record.cwd}`)
  if (record.reply) lines.push(`执行会话最终回复（节选）：\n${truncateText(record.reply, 1800)}`)
  if (Array.isArray(deliverables) && deliverables.length > 0) {
    lines.push('登记的交付物：')
    for (const d of deliverables) {
      lines.push(`- ${d.name || '交付物'}${d.path ? `：${d.path}` : ''}${d.note ? `（${d.note}）` : ''}`)
    }
  } else {
    lines.push('登记的交付物：无（请根据完成标准与实际工作目录判断）')
  }
  if (checksResult && checksResult.total > 0) {
    lines.push(`机器检查结果（${checksResult.passed}/${checksResult.total} 通过）：`)
    for (const c of checksResult.checks) {
      lines.push(`- [${c.status === 'passed' ? '通过' : '失败'}] ${c.type} ${c.path}${c.value ? ` @ ${JSON.stringify(c.value)}` : ''}：${c.detail || ''}`)
    }
  } else {
    lines.push('机器检查结果：未设置机器检查')
  }
  if (focus) lines.push(`复核重点：${focus}`)
  lines.push('')
  lines.push('请实际读取相关文件后再下结论。必须严守只读边界。')
  lines.push('最终回复只输出一个 JSON 代码块，不要输出其它文字：')
  lines.push('```json')
  lines.push('{')
  lines.push('  "verdict": "pass 或 fail",')
  lines.push('  "summary": "一句话复核结论",')
  lines.push('  "evidence": ["检查依据，例如文件路径与观察到的内容"],')
  lines.push('  "issues": ["不通过时列出需要返工的问题；通过时为空数组"]')
  lines.push('}')
  lines.push('```')
  return lines.join('\n')
}

function asStringArray(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item.trim()
        if (item && typeof item === 'object') {
          return String(item.detail ?? item.summary ?? item.note ?? item.path ?? JSON.stringify(item)).trim()
        }
        return String(item ?? '').trim()
      })
      .filter(Boolean)
  }
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

function mapVerdict(value) {
  if (value === true) return 'passed'
  if (value === false) return 'failed'
  const text = String(value ?? '').trim().toLowerCase()
  if (['pass', 'passed', 'ok', 'approve', 'approved', '通过', '合格'].includes(text)) return 'passed'
  if (['fail', 'failed', 'reject', 'rejected', '不通过', '未通过', '失败', '不合格'].includes(text)) return 'failed'
  return ''
}

function findJsonObjects(text) {
  const objects = []
  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== '{') continue
    let depth = 0
    let inString = false
    let escaped = false
    for (let i = start; i < text.length; i += 1) {
      const ch = text[i]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') inString = true
      else if (ch === '{') depth += 1
      else if (ch === '}') {
        depth -= 1
        if (depth === 0) {
          objects.push(text.slice(start, i + 1))
          break
        }
      }
    }
  }
  return objects
}

export function parseReviewReply(reply) {
  const raw = String(reply ?? '')
  if (!raw.trim()) {
    return { status: 'error', summary: '复核会话未返回内容', evidence: [], issues: ['复核会话未返回可解析的结论'], rawReply: '' }
  }
  const candidates = []
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi
  let fence
  while ((fence = fenceRe.exec(raw)) !== null) candidates.push(fence[1].trim())
  candidates.push(raw.trim())
  candidates.push(...findJsonObjects(raw))
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
      const verdict = mapVerdict(parsed.verdict ?? parsed.result ?? parsed.passed ?? parsed.conclusion)
      if (!verdict) continue
      const summary = String(parsed.summary ?? parsed.reason ?? parsed.detail ?? '').trim()
        || (verdict === 'passed' ? '复核通过' : '复核不通过')
      const evidence = asStringArray(parsed.evidence ?? parsed.evidences ?? parsed.basis)
      let issues = asStringArray(parsed.issues ?? parsed.open_issues ?? parsed.problems)
      if (verdict === 'failed' && issues.length === 0) issues = [summary]
      return {
        status: verdict,
        summary,
        evidence,
        issues: verdict === 'passed' ? [] : issues,
        rawReply: raw,
      }
    } catch {}
  }
  // Fallback: tolerate plain-text verdicts when the model forgets JSON.
  const normalized = raw.replace(/\s+/g, ' ')
  const hasFail = /不通过|未通过|复核失败|不合格|\bfail(?:ed)?\b/i.test(normalized)
  const hasPass = !hasFail && /通过|合格|\bpass(?:ed)?\b/i.test(normalized)
  if (hasFail || hasPass) {
    const status = hasFail ? 'failed' : 'passed'
    const summary = normalized.slice(0, 200)
    return {
      status,
      summary,
      evidence: [],
      issues: hasFail ? [summary] : [],
      rawReply: raw,
    }
  }
  return {
    status: 'error',
    summary: '无法解析复核结论（未找到 JSON verdict）',
    evidence: [],
    issues: ['复核结论格式无法解析'],
    rawReply: raw,
  }
}
