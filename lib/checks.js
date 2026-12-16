/**
 * Machine checks for task completion criteria (Batch 2).
 *
 * Supported checks:
 * - file_exists:       path exists (file or directory)
 * - file_contains:     file text contains `value`
 * - file_not_contains: file text does not contain `value`
 * - heading_contains:  at least one Markdown heading (ATX or setext) contains `value`
 *
 * Paths are resolved against the task's cwd. Checks are evaluated when an
 * execution round ends (and again when the coordinator closes or takes over).
 */
import fs from 'node:fs'
import path from 'node:path'

export const CHECK_TYPES = Object.freeze([
  'file_exists',
  'file_contains',
  'file_not_contains',
  'heading_contains',
])

const TYPE_ALIASES = new Map([
  ['file_exists', 'file_exists'],
  ['file-exists', 'file_exists'],
  ['exists', 'file_exists'],
  ['file_contains', 'file_contains'],
  ['file-contains', 'file_contains'],
  ['contains', 'file_contains'],
  ['file_not_contains', 'file_not_contains'],
  ['file-not-contains', 'file_not_contains'],
  ['not_contains', 'file_not_contains'],
  ['not-contains', 'file_not_contains'],
  ['heading_contains', 'heading_contains'],
  ['heading-contains', 'heading_contains'],
  ['title_contains', 'heading_contains'],
  ['title-contains', 'heading_contains'],
  ['heading', 'heading_contains'],
  ['title', 'heading_contains'],
])

const MAX_CHECKS = 50
const MAX_FILE_BYTES = 32 * 1024 * 1024

function pickString(value, fallback = '') {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

function canonicalType(raw) {
  const key = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '_')
  const direct = TYPE_ALIASES.get(key)
  if (direct) return direct
  const kebab = TYPE_ALIASES.get(key.replace(/_/g, '-'))
  if (kebab) return kebab
  return ''
}

export function normalizeChecks(input) {
  if (input === undefined || input === null) return []
  if (!Array.isArray(input)) throw new Error('checks 必须是数组')
  if (input.length > MAX_CHECKS) throw new Error(`checks 最多 ${MAX_CHECKS} 项`)
  const checks = []
  for (let i = 0; i < input.length; i += 1) {
    const raw = input[i]
    if (!raw || typeof raw !== 'object') throw new Error(`checks[${i}] 必须是对象`)
    const type = canonicalType(raw.type)
    if (!type) {
      throw new Error(`checks[${i}].type 不支持：${String(raw.type ?? '')}（支持 ${CHECK_TYPES.join(' / ')}）`)
    }
    const rawPath = pickString(raw.path) || pickString(raw.file)
    if (!rawPath) throw new Error(`checks[${i}].path 不能为空`)
    let value = ''
    if (type !== 'file_exists') {
      value = typeof raw.value === 'string'
        ? raw.value
        : (typeof raw.text === 'string'
          ? raw.text
          : (typeof raw.contains === 'string' ? raw.contains : ''))
      if (value === '') throw new Error(`checks[${i}].value 不能为空（${type} 需要检查文本）`)
    }
    checks.push({
      type,
      path: rawPath,
      value,
      label: typeof raw.label === 'string' ? raw.label.trim() : '',
      caseSensitive: raw.case_sensitive === false || raw.caseSensitive === false ? false : true,
    })
  }
  return checks
}

function readFileText(resolvedPath) {
  let stat
  try {
    stat = fs.statSync(resolvedPath)
  } catch (err) {
    return { ok: false, detail: err?.code === 'ENOENT' ? '文件不存在' : `无法读取文件：${err?.message || err}` }
  }
  if (!stat.isFile()) return { ok: false, detail: '路径不是普通文件' }
  if (stat.size > MAX_FILE_BYTES) return { ok: false, detail: `文件过大（${stat.size} 字节，上限 ${MAX_FILE_BYTES}）` }
  try {
    return { ok: true, text: fs.readFileSync(resolvedPath, 'utf8'), size: stat.size }
  } catch (err) {
    return { ok: false, detail: `读取失败：${err?.message || err}` }
  }
}

function matchText(haystack, needle, caseSensitive) {
  if (caseSensitive) return haystack.includes(needle)
  return haystack.toLowerCase().includes(needle.toLowerCase())
}

export function extractMarkdownHeadings(text) {
  const lines = String(text ?? '').split(/\r?\n/)
  const headings = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const atx = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line)
    if (atx && atx[1].trim()) {
      headings.push(atx[1].trim())
      continue
    }
    if (line.trim() === '') continue
    const next = i + 1 < lines.length ? lines[i + 1] : ''
    if (/^\s{0,3}(=+|-{2,})\s*$/.test(next)) {
      // Setext heading: non-empty line followed by === or --- underline.
      const underline = next.trim()
      if (underline.startsWith('=') && underline.length >= 1) headings.push(line.trim())
      else if (underline.startsWith('-') && underline.length >= 2) headings.push(line.trim())
      i += 1
    }
  }
  return headings
}

function evaluateOne(check, cwd, checkedAt) {
  const resolvedPath = path.resolve(cwd || process.cwd(), check.path)
  const base = {
    type: check.type,
    label: check.label || '',
    path: check.path,
    resolvedPath,
    value: check.value,
    caseSensitive: check.caseSensitive,
    checkedAt,
  }
  if (check.type === 'file_exists') {
    try {
      const stat = fs.statSync(resolvedPath)
      const kind = stat.isDirectory() ? '目录' : (stat.isFile() ? '文件' : '路径')
      return { ...base, status: 'passed', detail: `${kind}存在（${stat.size} 字节）：${resolvedPath}` }
    } catch (err) {
      return { ...base, status: 'failed', detail: err?.code === 'ENOENT' ? `文件不存在：${resolvedPath}` : `无法访问：${err?.message || err}` }
    }
  }
  const file = readFileText(resolvedPath)
  if (!file.ok) return { ...base, status: 'failed', detail: file.detail }
  if (check.type === 'file_contains') {
    const passed = matchText(file.text, check.value, check.caseSensitive)
    return {
      ...base,
      status: passed ? 'passed' : 'failed',
      detail: passed ? `包含目标文本「${check.value}」` : `未找到目标文本「${check.value}」`,
    }
  }
  if (check.type === 'file_not_contains') {
    const found = matchText(file.text, check.value, check.caseSensitive)
    return {
      ...base,
      status: found ? 'failed' : 'passed',
      detail: found ? `发现禁止文本「${check.value}」` : `未包含禁止文本「${check.value}」`,
    }
  }
  if (check.type === 'heading_contains') {
    const headings = extractMarkdownHeadings(file.text)
    const match = headings.find((heading) => matchText(heading, check.value, check.caseSensitive))
    return {
      ...base,
      status: match ? 'passed' : 'failed',
      detail: match
        ? `标题匹配「${match}」`
        : `未找到包含「${check.value}」的标题（共 ${headings.length} 个标题）`,
    }
  }
  return { ...base, status: 'failed', detail: `未知检查类型：${check.type}` }
}

export function runChecks(checks, cwd) {
  const list = Array.isArray(checks) ? checks : []
  const checkedAt = Date.now()
  if (list.length === 0) {
    return { status: 'skipped', total: 0, passed: 0, failed: 0, checkedAt, checks: [] }
  }
  const results = list.map((check, index) => ({
    index,
    ...evaluateOne(check, cwd, checkedAt),
  }))
  const failed = results.filter((item) => item.status !== 'passed').length
  return {
    status: failed === 0 ? 'passed' : 'failed',
    total: results.length,
    passed: results.length - failed,
    failed,
    checkedAt,
    checks: results,
  }
}

export function checksSummary(result) {
  if (!result) return ''
  if (result.status === 'skipped' || !result.total) return '未设置机器检查'
  return `机器检查 ${result.passed}/${result.total} 通过${result.failed ? `，${result.failed} 项失败` : ''}`
}
