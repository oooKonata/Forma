import { hideIconTooltip, showIconTooltip } from './iconTooltip'

/**
 * Interactive controls still carry plain `title` attributes, which would fall
 * back to the browser's own tooltip. This layer steals those titles on hover and
 * plays them through the same plate the icon cards use, so every tooltip in the
 * app reads the same: 24px tall, 6px radius, black plate, 12px white label.
 */

/** Icon cards already run a richer tooltip; leave them alone. */
const OWN_TOOLTIP = '.tile, .tile-wrap'

const TIP_DATA = 'hoverTip'

let current: HTMLElement | null = null

const textOf = (el: HTMLElement): string => (el.getAttribute('title') ?? '').trim()

const targetOf = (node: EventTarget | null): HTMLElement | null => {
  if (!(node instanceof Element)) return null

  const el = node.closest<HTMLElement>('[title]')

  if (!el || el.closest(OWN_TOOLTIP) || !textOf(el)) return null

  return el
}

/**
 * Inputs sit inside a bordered `.input-box` that also holds a leading prefix
 * (W, H, X, Y, a color swatch...). Anchoring the plate on the `<input>` itself
 * therefore pushes it ~12px to the right of the visible field. Center on the
 * whole box instead; everything else keeps its own rectangle.
 */
const anchorOf = (el: HTMLElement): Element =>
  el.closest<HTMLElement>('.input-box') ?? el

const adopt = (el: HTMLElement): void => {
  if (current === el) return

  release()

  const text = textOf(el)

  el.dataset[TIP_DATA] = text
  // Keep the browser from drawing its own bubble on top of ours.
  el.removeAttribute('title')

  current = el
  showIconTooltip(text, anchorOf(el))
}

function release(): void {
  const el = current

  current = null

  if (el) {
    const text = el.dataset[TIP_DATA]

    delete el.dataset[TIP_DATA]

    // Only put it back if nothing re-rendered the title in the meantime.
    if (text !== undefined && !el.hasAttribute('title')) el.setAttribute('title', text)
  }

  hideIconTooltip()
}

/** Call once at the app root; returns the teardown. */
export function installHoverTips(): () => void {
  const onOver = (event: PointerEvent): void => {
    const el = targetOf(event.target)

    if (el) adopt(el)
  }

  const onOut = (event: PointerEvent): void => {
    if (!current) return

    const to = event.relatedTarget

    if (to instanceof Node && current.contains(to)) return

    release()
  }

  // A click usually re-renders or navigates; drop the plate right away.
  const onDown = (): void => release()

  // Any scroll moves the target out from under the plate.
  const onScroll = (): void => release()

  document.addEventListener('pointerover', onOver, true)
  document.addEventListener('pointerout', onOut, true)
  document.addEventListener('pointerdown', onDown, true)
  window.addEventListener('scroll', onScroll, true)

  return () => {
    document.removeEventListener('pointerover', onOver, true)
    document.removeEventListener('pointerout', onOut, true)
    document.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('scroll', onScroll, true)
    release()
  }
}
