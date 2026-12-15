import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'

export type IconExportInput = {
  name: string
  nodes: IconNode
  paint: IconPaint
  strokeWidth: number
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

const jsxStyle = (value: string): string => {
  const declarations = value
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf(':')
      if (index < 0) return ''
      const key = part.slice(0, index).trim().replace(/-([a-z])/g, (_, l: string) => l.toUpperCase())
      const raw = part.slice(index + 1).trim()
      const numeric = /^-?[0-9.]+$/.test(raw)
      return `${key}: ${numeric ? raw : JSON.stringify(raw)}`
    })
    .filter(Boolean)
    .join(', ')
  return `{{ ${declarations} }}`
}

const jsxNode = (tag: string, attrs: Record<string, unknown>): string => {
  const entries = Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => {
      const name = jsxAttrName(key)
      if (key === 'style' && typeof value === 'string') {
        return `${name}=${jsxStyle(value)}`
      }
      if (typeof value === 'number') return `${name}={${value}}`
      return `${name}=${JSON.stringify(String(value))}`
    })
  return `<${tag}${entries.length ? ` ${entries.join(' ')}` : ''} />`
}

export const buildReactComponent = ({
  name,
  nodes,
  paint,
  strokeWidth,
}: IconExportInput): string => {
  const component = componentName(name)
  const children = nodes
    .map(([tag, attrs]) => `      ${jsxNode(tag, attrs)}`)
    .join('\n')
  const filled = paint === 'fill'
  return `import type { SVGProps } from 'react'

export function ${component}(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="${filled ? 'currentColor' : 'none'}"
      stroke="${filled ? 'none' : 'currentColor'}"
      strokeWidth={${Number(strokeWidth.toFixed(3))}}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
${children}
    </svg>
  )
}
`
}

const vueNode = (tag: string, attrs: Record<string, unknown>): string => {
  const entries = Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => {
      const raw = typeof value === 'number' ? String(value) : String(value)
      const escaped = raw
        .replaceAll('&', '&amp;')
        .replaceAll('"', '&quot;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
      return `${key}="${escaped}"`
    })
  return `    <${tag}${entries.length ? ` ${entries.join(' ')}` : ''} />`
}

export const buildVueComponent = ({
  nodes,
  paint,
  strokeWidth,
}: IconExportInput): string => {
  const children = nodes.map(([tag, attrs]) => vueNode(tag, attrs)).join('\n')
  const filled = paint === 'fill'
  const width = Number(strokeWidth.toFixed(3))
  return `<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number
    color?: string
    strokeWidth?: number
  }>(),
  { size: 24, color: 'currentColor', strokeWidth: ${width} },
)
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="${filled ? 'currentColor' : 'none'}"
    stroke="${filled ? 'none' : 'currentColor'}"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :style="{ color }"
  >
${children}
  </svg>
</template>
`
}
