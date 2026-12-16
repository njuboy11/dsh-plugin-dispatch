/**
 * Space `context.md` helpers (pure functions, host side only).
 *
 * A space keeps its briefing in a real `context.md` file with seven canonical
 * sections. The file is Markdown, so the coordinator may also pass a complete
 * custom document through `space_context_write(content=...)`; section updates
 * preserve every other line of the document.
 */

export const CONTEXT_SECTIONS = Object.freeze([
  { key: 'latest', title: '最新进展' },
  { key: 'advice', title: '推进建议' },
  { key: 'conventions', title: '约定' },
  { key: 'decisions', title: '已定事项' },
  { key: 'progress', title: '进展' },
  { key: 'openQuestions', title: '待定问题' },
  { key: 'nextSteps', title: '下一步' },
])

const ALIASES = new Map()
for (const section of CONTEXT_SECTIONS) {
  ALIASES.set(section.title, section.title)
  ALIASES.set(section.key.toLowerCase(), section.title)
  ALIASES.set(section.key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), section.title)
}
// Friendly English aliases models commonly emit.
for (const [alias, title] of [
  ['latest', '最新进展'],
  ['latest_progress', '最新进展'],
  ['latest-progress', '最新进展'],
  ['recommendation', '推进建议'],
  ['recommendations', '推进建议'],
  ['advice', '推进建议'],
  ['agreement', '约定'],
  ['agreements', '约定'],
  ['convention', '约定'],
  ['conventions', '约定'],
  ['decisions', '已定事项'],
  ['decided', '已定事项'],
  ['progress', '进展'],
  ['open_questions', '待定问题'],
  ['open-questions', '待定问题'],
  ['openQuestions', '待定问题'],
  ['questions', '待定问题'],
  ['next_steps', '下一步'],
  ['next-steps', '下一步'],
  ['nextSteps', '下一步'],
  ['next', '下一步'],
]) {
  ALIASES.set(alias, title)
}

/**
 * Resolve a section title or alias to the canonical Chinese heading.
 * Unknown non-empty titles are kept as custom sections so a user-authored
 * `context.md` never loses information.
 * @param {string} value
 * @returns {string}
 */
export function normalizeSectionTitle(value) {
  const raw = String(value ?? '').trim().replace(/^#+\s*/, '').replace(/\s+/g, ' ')
  if (!raw) return ''
  return ALIASES.get(raw) ?? ALIASES.get(raw.toLowerCase()) ?? raw
}

/**
 * Build the initial `context.md` for a new space.
 * @param {string} name
 * @returns {string}
 */
export function defaultContextMd(name) {
  const title = String(name ?? '').trim() || '未命名事项'
  const lines = [`# ${title}`]
  for (const section of CONTEXT_SECTIONS) {
    lines.push('', `## ${section.title}`, '')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

function splitLines(md) {
  return String(md ?? '').replace(/\r\n?/g, '\n').split('\n')
}

function headingOf(line) {
  const match = /^##\s+(.+?)\s*#*\s*$/.exec(line)
  return match ? normalizeSectionTitle(match[1]) : null
}

/**
 * Parse `##` sections from context.md. The seven canonical sections are always
 * returned in canonical order (empty string when absent); custom sections then
 * follow in file order.
 * @param {string} md
 * @returns {{ key: string, title: string, content: string }[]}
 */
export function parseContextSections(md) {
  const lines = splitLines(md)
  const found = new Map()
  const order = []
  let current = null
  let buffer = []
  const flush = () => {
    if (!current) return
    const content = buffer.join('\n').trim()
    if (!found.has(current)) found.set(current, content)
    buffer = []
  }
  for (const line of lines) {
    const heading = headingOf(line)
    if (heading) {
      flush()
      current = heading
      if (!order.includes(heading)) order.push(heading)
      continue
    }
    if (current) buffer.push(line)
  }
  flush()

  const sections = CONTEXT_SECTIONS.map((section) => ({
    key: section.key,
    title: section.title,
    content: found.get(section.title) ?? '',
  }))
  const canonical = new Set(CONTEXT_SECTIONS.map((section) => section.title))
  for (const title of order) {
    if (canonical.has(title)) continue
    sections.push({
      key: `custom-${sections.length}`,
      title,
      content: found.get(title) ?? '',
    })
  }
  return sections
}

/**
 * Replace or append one section, preserving all other document content.
 * @param {string} md current context.md
 * @param {string} section heading or alias
 * @param {string} content new section body
 * @param {boolean} [append] append to the existing section body
 * @returns {string}
 */
export function upsertContextSection(md, section, content, append = false) {
  const title = normalizeSectionTitle(section)
  if (!title) throw new Error('章节名不能为空')
  const body = String(content ?? '').replace(/\r\n?/g, '\n').trim()
  const lines = splitLines(md ?? '')
  let headingIndex = -1
  for (let i = 0; i < lines.length; i++) {
    if (headingOf(lines[i]) === title) {
      headingIndex = i
      break
    }
  }

  if (headingIndex >= 0) {
    let end = lines.length
    for (let i = headingIndex + 1; i < lines.length; i++) {
      if (/^##\s+/.test(lines[i])) {
        end = i
        break
      }
    }
    const previous = lines.slice(headingIndex + 1, end).join('\n').trim()
    let nextBody = body
    if (append) {
      if (previous && body) nextBody = `${previous}\n${body}`
      else nextBody = previous || body
    }
    const replacement = ['', ...(nextBody ? nextBody.split('\n') : []), '']
    // Keep exactly one blank line before the next heading (or EOF).
    lines.splice(headingIndex + 1, end - headingIndex - 1, ...replacement)
    // Collapse blank lines at EOF but keep a final newline.
    const out = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()
    return `${out}\n`
  }

  const out = lines.join('\n').trimEnd()
  const prefix = out ? `${out}\n\n` : ''
  const suffix = body ? `${body}\n` : ''
  return `${prefix}## ${title}\n\n${suffix}`.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/**
 * Update the document H1 when a space is renamed. Only touches an existing
 * leading `# ` heading; user-authored content below it is preserved.
 * @param {string} md
 * @param {string} newName
 * @returns {string}
 */
export function renameContextTitle(md, newName) {
  const name = String(newName ?? '').trim()
  if (!name) return String(md ?? '')
  const lines = splitLines(md ?? '')
  const first = lines.findIndex((line) => line.trim() !== '')
  if (first >= 0 && /^#\s+/.test(lines[first])) {
    lines[first] = `# ${name}`
    return lines.join('\n')
  }
  return `# ${name}\n\n${lines.join('\n').trimStart()}`.trimEnd() + '\n'
}

/**
 * Merge a batch of section updates in order.
 * @param {string} md
 * @param {{ section: string, content: string, append?: boolean }[]} updates
 * @returns {string}
 */
export function applyContextUpdates(md, updates) {
  let out = String(md ?? '')
  for (const update of updates ?? []) {
    if (!update || typeof update !== 'object') continue
    out = upsertContextSection(out, update.section, update.content, update.append === true)
  }
  return out
}
