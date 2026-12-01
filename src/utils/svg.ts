import type { IconNode } from 'lucide'

type SvgOptions = {
  color: string
  size: number
  strokeWidth: number
}

const escapeAttribute = (value: string | number | undefined) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

export const makeSvg = (nodes: IconNode, options: SvgOptions) => {
  const children = nodes
    .map(([tag, attrs]) => {
      const attributes = Object.entries(attrs)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}="${escapeAttribute(value)}"`)
        .join(' ')

      return `  <${tag}${attributes ? ` ${attributes}` : ''} />`
    })
    .join('\n')

  const rootAttributes = [
    'xmlns="http://www.w3.org/2000/svg"',
    `width="${options.size}"`,
    `height="${options.size}"`,
    'viewBox="0 0 24 24"',
    'fill="none"',
    `stroke="${escapeAttribute(options.color)}"`,
    `stroke-width="${options.strokeWidth}"`,
    'stroke-linecap="round"',
    'stroke-linejoin="round"',
  ]

  return [
    '<svg',
    ...rootAttributes.map((attribute) => `  ${attribute}`),
    '>',
    children,
    '</svg>',
  ].join('\n')
}
