import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'
import { substituteCurrentColor } from '@/utils/element-style'

type SvgOptions = {
  /** Fallback colour for both channels. */
  color: string
  size: number
  strokeWidth: number
  fillColor?: string
  strokeColor?: string
  fillOpacity?: number
  strokeOpacity?: number
  /** Effective channel state; absent derives from paint (legacy callers). */
  fillActive?: boolean
  strokeActive?: boolean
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
  const fillColor = options.fillColor ?? options.color
  const strokeColor = options.strokeColor ?? options.color
  const fillOpacity = options.fillOpacity ?? 1
  const strokeOpacity = options.strokeOpacity ?? 1
  const fillActive = options.fillActive ?? paint === 'fill'
  const strokeActive = options.strokeActive ?? paint !== 'fill'
  const children = nodes
    .map(([tag, attrs]) => {
      const attributes = Object.entries(attrs)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => {
          const inactive =
            (key === 'fill' && !fillActive) || (key === 'stroke' && !strokeActive)
          const resolved =
            typeof value === 'string'
              ? inactive
                ? 'none'
                : substituteCurrentColor(
                    value,
                    key === 'fill'
                      ? fillColor
                      : key === 'stroke'
                        ? strokeColor
                        : options.color,
                  )
              : value
          return `${key}="${escapeAttribute(resolved)}"`
        })
        .join(' ')

      return `  <${tag}${attributes ? ` ${attributes}` : ''} />`
    })
    .join('\n')

  // The root carries the document defaults; per-element attributes (e.g. a
  // filled shape inside a line icon) override them on the child.
  const rootAttributes = [
    'xmlns="http://www.w3.org/2000/svg"',
    `width="${options.size}"`,
    `height="${options.size}"`,
    'viewBox="0 0 24 24"',
    fillActive ? `fill="${escapeAttribute(fillColor)}"` : 'fill="none"',
    strokeActive ? `stroke="${escapeAttribute(strokeColor)}"` : 'stroke="none"',
    ...(strokeActive
      ? [
          `stroke-width="${options.strokeWidth}"`,
          ...(strokeOpacity !== 1
            ? [`stroke-opacity="${escapeAttribute(strokeOpacity)}"`]
            : []),
          'stroke-linecap="round"',
          'stroke-linejoin="round"',
        ]
      : []),
    ...(fillActive && fillOpacity !== 1
      ? [`fill-opacity="${escapeAttribute(fillOpacity)}"`]
      : []),
  ]

  return [
    '<svg',
    ...rootAttributes.map((attribute) => `  ${attribute}`),
    '>',
    children,
    '</svg>',
  ].join('\n')
}
