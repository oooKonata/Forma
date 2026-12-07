import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'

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

export const makeSvg = (
  nodes: IconNode,
  options: SvgOptions,
  paint: IconPaint = 'stroke',
) => {
  const children = nodes
    .map(([tag, attrs]) => {
      const attributes = Object.entries(attrs)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}="${escapeAttribute(value)}"`)
        .join(' ')

      return `  <${tag}${attributes ? ` ${attributes}` : ''} />`
    })
    .join('\n')

  // Filled artwork is painted by the root fill; line icons carry the stroke
  // settings so the copied markup matches what the preview shows.
  const rootAttributes =
    paint === 'fill'
      ? [
          'xmlns="http://www.w3.org/2000/svg"',
          `width="${options.size}"`,
          `height="${options.size}"`,
          'viewBox="0 0 24 24"',
          `fill="${escapeAttribute(options.color)}"`,
        ]
      : [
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
