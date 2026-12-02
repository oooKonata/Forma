import { onBeforeUnmount, onMounted, ref } from 'vue'

type ScrollSource = HTMLElement | Window

const isWindowSource = (source: ScrollSource | null): source is Window =>
  source === window

const readMetrics = (source: ScrollSource) => {
  if (isWindowSource(source)) {
    const doc = document.documentElement
    return {
      top: window.scrollY,
      total: doc.scrollHeight,
      view: window.innerHeight,
    }
  }

  return {
    top: source.scrollTop,
    total: source.scrollHeight,
    view: source.clientHeight,
  }
}

const MIN_THUMB = 40
const IDLE_DELAY = 900

/**
 * Drives a minimal overlay scrollbar: no track, no arrow buttons, and it never
 * takes part in layout width. The caller renders the thumb.
 */
export const useOverlayScrollbar = (getSource: () => ScrollSource | null) => {
  const thumbTop = ref(0)
  const thumbHeight = ref(0)
  const visible = ref(false)

  let hideTimer: number | undefined
  let frame = 0
  let observer: ResizeObserver | null = null

  const update = () => {
    const source = getSource()
    if (!source) return

    const { top, total, view } = readMetrics(source)
    if (total <= view + 1) {
      thumbHeight.value = 0
      return
    }

    const height = Math.max(MIN_THUMB, Math.round((view / total) * view))
    const maxTop = view - height

    thumbHeight.value = height
    thumbTop.value = Math.max(0, Math.round((top / (total - view)) * maxTop))
  }

  const hideLater = (delay: number) => {
    window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(() => {
      visible.value = false
    }, delay)
  }

  const reveal = () => {
    visible.value = true
    hideLater(IDLE_DELAY)
  }

  const onScroll = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      update()
      reveal()
    })
  }

  const onResize = () => update()

  const onEnter = () => {
    update()
    visible.value = true
    window.clearTimeout(hideTimer)
  }

  const onLeave = () => {
    window.clearTimeout(hideTimer)
    hideLater(200)
  }

  const startDrag = (event: PointerEvent) => {
    const source = getSource()
    if (!source || event.button !== 0) return

    event.preventDefault()

    const { top, total, view } = readMetrics(source)
    if (total <= view + 1) return

    const height = Math.max(MIN_THUMB, Math.round((view / total) * view))
    const maxTop = Math.max(1, view - height)
    const range = Math.max(1, total - view)
    const startY = event.clientY
    const startTop = top

    visible.value = true
    window.clearTimeout(hideTimer)

    const move = (moveEvent: PointerEvent) => {
      const delta = ((moveEvent.clientY - startY) / maxTop) * range
      const next = Math.min(range, Math.max(0, startTop + delta))

      if (isWindowSource(source)) window.scrollTo({ top: next })
      else source.scrollTop = next
    }

    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      reveal()
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  onMounted(() => {
    const source = getSource()
    if (!source) return

    if (isWindowSource(source)) {
      window.addEventListener('scroll', onScroll, { passive: true })
    } else {
      source.addEventListener('scroll', onScroll, { passive: true })
    }
    window.addEventListener('resize', onResize)

    const observed = isWindowSource(source) ? document.body : source
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => update())
      observer.observe(observed)
    }

    update()
  })

  onBeforeUnmount(() => {
    const source = getSource()

    if (!isWindowSource(source)) {
      source?.removeEventListener('scroll', onScroll)
    }
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onResize)

    observer?.disconnect()
    observer = null
    window.clearTimeout(hideTimer)
    if (frame) cancelAnimationFrame(frame)
  })

  return {
    thumbTop,
    thumbHeight,
    visible,
    startDrag,
    onEnter,
    onLeave,
    update,
  }
}
