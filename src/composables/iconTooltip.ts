import { reactive } from 'vue'

export interface IconTooltipState {
  visible: boolean
  name: string
  x: number
  y: number
}

/** Single shared tooltip layer, rendered once at the app root. */
export const iconTooltipState = reactive<IconTooltipState>({
  visible: false,
  name: '',
  x: 0,
  y: 0,
})

export function showIconTooltip(name: string, target: Element | null) {
  if (!target) return

  const rect = target.getBoundingClientRect()
  const gap = 8
  const height = 24
  // Flip above when the target sits too close to the bottom edge.
  const roomBelow = rect.bottom + gap + height <= window.innerHeight - gap

  iconTooltipState.name = name
  iconTooltipState.x = rect.left + rect.width / 2
  iconTooltipState.y = roomBelow ? rect.bottom + gap : Math.max(gap, rect.top - gap - height)
  iconTooltipState.visible = true
}

export function hideIconTooltip() {
  iconTooltipState.visible = false
}
