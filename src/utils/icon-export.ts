import { parseSvgMarkup, type NormalizedNode } from '@/utils/svg-normalize'

export type IconExportInput = {
  name: string
  /** Canonical SVG markup — the exported component must match it exactly. */
  svg: string
}

const JSX_ATTR_NAMES: Record<string, string> = {
  class: 'className',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-miterlimit': 'strokeMiterlimit',
  'stroke-opacity': 'strokeOpacity',
  'fill-opacity': 'fillOpacity',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
}

const NUMERIC_ATTRS = new Set([
  'width',
  'height',
  'stroke-width',
  'fill-opacity',
  'stroke-opacity',
  'opacity',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'rx',
  'ry',
  'cx',
  'cy',
  'r',
])

export const componentName = (value: string): string => {
  const parts = value
    .replace(/\.svg$/i, '')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
  const pascal = parts
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
  if (!pascal) return 'IconGlyph'
  return /^[0-9]/.test(pascal) ? `Icon${pascal}` : pascal
}

const jsxAttrName = (key: string): string => {
  if (JSX_ATTR_NAMES[key]) return JSX_ATTR_NAMES[key]
  return key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
}

const jsxAttrs = (attrs: Record<string, string>): string =>
  Object.entries(attrs)
    .map(([key, value]) => {
      const name = jsxAttrName(key)
      if (NUMERIC_ATTRS.has(key) && /^-?[0-9.]+$/.test(value)) {
        return `${name}={${value}}`
      }
      return `${name}=${JSON.stringify(value)}`
    })
    .join(' ')

const jsxNode = ({ tag, attrs }: NormalizedNode): string => {
  const serialized = jsxAttrs(attrs)
  return `<${tag}${serialized ? ` ${serialized}` : ''} />`
}

export const buildReactComponent = ({ name, svg }: IconExportInput): string => {
  const component = componentName(name)
  const parsed = parseSvgMarkup(svg)
  const rootAttrs = parsed?.rootAttrs ?? {}
  const children = (parsed?.children ?? [])
    .map((node) => `      ${jsxNode(node)}`)
    .join('\n')
  const rootPaint = jsxAttrs(rootAttrs)
  return `import type { SVGProps } from 'react'

export function ${component}(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={${parsed?.width ?? 24}}
      height={${parsed?.height ?? 24}}
      viewBox=${JSON.stringify(parsed?.viewBox ?? '0 0 24 24')}${rootPaint ? `\n      ${rootPaint}` : ''}
      {...props}
    >
${children}
    </svg>
  )
}
`
}

const escapeVueAttribute = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

const vueAttrs = (attrs: Record<string, string>): string =>
  Object.entries(attrs)
    .map(([key, value]) => `${key}="${escapeVueAttribute(value)}"`)
    .join(' ')

const vueNode = ({ tag, attrs }: NormalizedNode): string => {
  const serialized = vueAttrs(attrs)
  return `    <${tag}${serialized ? ` ${serialized}` : ''} />`
}

export const buildVueComponent = ({ svg }: IconExportInput): string => {
  const parsed = parseSvgMarkup(svg)
  const rootAttrs = parsed?.rootAttrs ?? {}
  const children = (parsed?.children ?? []).map(vueNode).join('\n')
  const rootPaint = vueAttrs(rootAttrs)
  const defaultSize = /^[0-9.]+$/.test(parsed?.width ?? '') ? parsed?.width : '24'
  return `<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: ${defaultSize} })
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="${escapeVueAttribute(parsed?.viewBox ?? '0 0 24 24')}"${rootPaint ? `\n    ${rootPaint}` : ''}
  >
${children}
  </svg>
</template>
`
}
