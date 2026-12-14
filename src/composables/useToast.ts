import { readonly, ref } from 'vue'

/** A single transient message shown by AppToast. */
export type ToastTone = 'success' | 'error'

export type ToastMessage = {
  id: number
  message: string
  tone: ToastTone
}

/**
 * Toasts are page-level feedback: the editor and the views share one queue so
 * a save result survives the component that triggered it. Auto-dismiss after
 * ~3.2s, and keep the newest messages at the end.
 */
const TOAST_DURATION = 3200
const MAX_TOASTS = 4

const toasts = ref<ToastMessage[]>([])
const timers = new Map<number, number>()
let nextId = 1

const dismissToast = (id: number): void => {
  const timer = timers.get(id)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timers.delete(id)
  }
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

/** Shows a message and returns its id. Empty messages are ignored. */
const showToast = (message: string, tone: ToastTone = 'success'): number => {
  const text = message.trim()
  if (!text) return 0
  const id = nextId
  nextId += 1
  toasts.value = [...toasts.value, { id, message: text, tone }].slice(
    -MAX_TOASTS,
  )
  timers.set(
    id,
    window.setTimeout(() => dismissToast(id), TOAST_DURATION),
  )
  return id
}

export const useToast = () => ({
  toasts: readonly(toasts),
  showToast,
  dismissToast,
})
