import type { IconNode } from 'lucide'
import type { IconChannel, IconPaint } from '@/types/icon'

/** Raw channel flags stored on custom icons / passed to the editor. */
export interface IconChannelFlags {
  fillEnabled?: boolean
  fillVisible?: boolean
  strokeEnabled?: boolean
  strokeVisible?: boolean
}

export interface ResolvedIconChannels {
  fillEnabled: boolean
  fillVisible: boolean
  strokeEnabled: boolean
  strokeVisible: boolean
  /** Effective paint: a channel paints only when enabled and visible. */
  fillActive: boolean
  strokeActive: boolean
}

/** Legacy icons carry only `paint`; it decides which channel starts enabled. */
export function resolveIconChannels(
  source?: (IconChannelFlags & { paint?: IconPaint }) | null,
): ResolvedIconChannels {
  const paint = source?.paint ?? 'stroke'
  const fillEnabled = source?.fillEnabled ?? paint === 'fill'
  const strokeEnabled = source?.strokeEnabled ?? paint !== 'fill'
  const fillVisible = source?.fillVisible ?? true
  const strokeVisible = source?.strokeVisible ?? true
  return {
    fillEnabled,
    fillVisible,
    strokeEnabled,
    strokeVisible,
    fillActive: fillEnabled && fillVisible,
    strokeActive: strokeEnabled && strokeVisible,
  }
}

export function channelFlags(channels: ResolvedIconChannels): Required<IconChannelFlags> {
  return {
    fillEnabled: channels.fillEnabled,
    fillVisible: channels.fillVisible,
    strokeEnabled: channels.strokeEnabled,
    strokeVisible: channels.strokeVisible,
  }
}

export function isChannelActive(
  channels: Pick<ResolvedIconChannels, 'fillActive' | 'strokeActive'>,
  channel: IconChannel,
): boolean {
  return channel === 'fill' ? channels.fillActive : channels.strokeActive
}

const explicitPaint = (attrs: Record<string, unknown>, key: IconChannel): boolean => {
  const value = attrs[key]
  if (typeof value !== 'string') return value !== undefined && value !== null
  const normalized = value.trim().toLowerCase()
  return normalized !== '' && normalized !== 'none' && normalized !== 'transparent'
}

export interface ChannelMigrationResult {
  channels: ResolvedIconChannels
  nodes: IconNode
  migrated: boolean
}

/**
 * Resolves the paint channels for an icon that may predate channels.
 *
 * Old icons only stored `paint`, and mixed-paint imports kept per-element fill
 * overrides on top of a stroke base. Turning the fill channel on for those
 * would newly fill every element that had no explicit fill, so elements
 * without an explicit fill get `fill="none"` materialized first. That keeps the
 * old rendering while letting the eye toggle hide the whole channel.
 */
export function resolveIconWithChannels(
  meta: (IconChannelFlags & { paint?: IconPaint }) | null | undefined,
  nodes: IconNode,
): ChannelMigrationResult {
  const explicit =
    meta?.fillEnabled !== undefined ||
    meta?.fillVisible !== undefined ||
    meta?.strokeEnabled !== undefined ||
    meta?.strokeVisible !== undefined
  const channels = resolveIconChannels(meta)
  if (explicit) return { channels, nodes, migrated: false }

  const paint = meta?.paint ?? 'stroke'
  let fillEnabled = paint === 'fill'
  let strokeEnabled = paint !== 'fill'
  let nodesChanged = false
  const next: IconNode = nodes.map(([tag, attrs]) => [tag, { ...attrs }] as IconNode[number])

  if (!fillEnabled && next.some(([, attrs]) => explicitPaint(attrs, 'fill'))) {
    fillEnabled = true
    nodesChanged = true
    for (const [, attrs] of next) {
      if (attrs.fill === undefined) attrs.fill = 'none'
    }
  }
  if (!strokeEnabled && next.some(([, attrs]) => explicitPaint(attrs, 'stroke'))) {
    strokeEnabled = true
    nodesChanged = true
    for (const [, attrs] of next) {
      if (attrs.stroke === undefined) attrs.stroke = 'none'
    }
  }
  void fillEnabled
  void strokeEnabled
  const resolved = resolveIconChannels({
    fillEnabled,
    strokeEnabled,
    fillVisible: true,
    strokeVisible: true,
  })
  return { channels: resolved, nodes: next, migrated: nodesChanged }
}
