/**
 * Minimal markdown renderer for the in-app skill reader.
 *
 * The design-system skill is a few hundred lines of headings, prose, tables and
 * fenced code, so this deliberately covers only what it uses: no nesting, no
 * block quotes, no reference links. Output is escaped before any markup is
 * added, so the source can never inject HTML into the page.
 */
export interface MarkdownHeading {
  id: string
  text: string
  level: 2 | 3
}

export interface RenderedMarkdown {
  html: string
  headings: MarkdownHeading[]
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** Inline markup: code first so its content is not interpreted again. */
const renderInline = (text: string): string => {
  const parts: string[] = []
  let rest = text

  const pattern = /`([^`]+)`/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(rest))) {
    parts.push(decorate(rest.slice(last, match.index)))
    parts.push(`<code>${escapeHtml(match[1])}</code>`)
    last = match.index + match[0].length
  }
  parts.push(decorate(rest.slice(last)))
  return parts.join('')
}

const decorate = (text: string): string =>
  escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')

const isTableRow = (line: string) => /^\|.*\|$/.test(line.trim())
const isTableRule = (line: string) => /^\|(\s*:?-{2,}:?\s*\|)+$/.test(line.trim().replace(/ +/g, ' '))

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())

export const renderMarkdown = (source: string): RenderedMarkdown => {
  const lines = source.replace(/\r\n/g, '\n').split('\n')

  // Skill files start with YAML front matter; the page header already shows it.
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
    if (end > 0) lines.splice(0, end + 1)
  }

  const html: string[] = []
  const headings: MarkdownHeading[] = []
  const used = new Set<string>()
  let index = 0

  const uniqueId = (text: string) => {
    const base = slugify(text) || 'section'
    let id = base
    let suffix = 2
    while (used.has(id)) id = `${base}-${suffix++}`
    used.add(id)
    return id
  }

  while (index < lines.length) {
    const line = lines[index]
    const trimmed = line.trim()

    if (!trimmed) {
      index += 1
      continue
    }

    // Fenced code block.
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim()
      const body: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        body.push(lines[index])
        index += 1
      }
      index += 1
      html.push(
        `<pre class="md-code"${language ? ` data-lang="${escapeHtml(language)}"` : ''}><code>${escapeHtml(
          body.join('\n'),
        )}</code></pre>`,
      )
      continue
    }

    // Headings.
    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed)
    if (heading) {
      const level = heading[1].length
      const text = heading[2].trim()
      if (level >= 2) {
        const id = uniqueId(text)
        headings.push({ id, text, level: level === 2 ? 2 : 3 })
        html.push(`<h${level} id="${id}">${renderInline(text)}</h${level}>`)
      } else {
        html.push(`<h1>${renderInline(text)}</h1>`)
      }
      index += 1
      continue
    }

    // Table.
    if (isTableRow(line) && index + 1 < lines.length && isTableRule(lines[index + 1])) {
      const head = splitRow(line)
      index += 2
      const rows: string[][] = []
      while (index < lines.length && isTableRow(lines[index])) {
        rows.push(splitRow(lines[index]))
        index += 1
      }
      html.push(
        `<div class="md-table"><table><thead><tr>${head
          .map((cell) => `<th>${renderInline(cell)}</th>`)
          .join('')}</tr></thead><tbody>${rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join('')}</tr>`,
          )
          .join('')}</tbody></table></div>`,
      )
      continue
    }

    // Unordered list.
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = []
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
        items.push(renderInline(lines[index].trim().replace(/^[-*]\s+/, '')))
        index += 1
      }
      html.push(`<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`)
      continue
    }

    // Ordered list.
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(renderInline(lines[index].trim().replace(/^\d+\.\s+/, '')))
        index += 1
      }
      html.push(`<ol>${items.map((item) => `<li>${item}</li>`).join('')}</ol>`)
      continue
    }

    // Horizontal rule.
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      html.push('<hr />')
      index += 1
      continue
    }

    // Paragraph: collect until a blank line or another block starts.
    const paragraph: string[] = []
    while (index < lines.length) {
      const current = lines[index].trim()
      if (!current || /^(#{1,4})\s+/.test(current) || current.startsWith('```')) break
      if (/^[-*]\s+/.test(current) || /^\d+\.\s+/.test(current)) break
      if (isTableRow(lines[index])) break
      if (/^(-{3,}|\*{3,})$/.test(current)) break
      paragraph.push(current)
      index += 1
    }
    if (paragraph.length) html.push(`<p>${renderInline(paragraph.join(' '))}</p>`)
  }

  return { html: html.join('\n'), headings }
}
