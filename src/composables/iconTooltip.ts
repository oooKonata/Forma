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

  iconTooltipState.name = name
  iconTooltipState.x = rect.left + rect.width / 2
  iconTooltipState.y = rect.bottom + 8
  iconTooltipState.visible = true
}

export function hideIconTooltip() {
  iconTooltipState.visible = false
}
