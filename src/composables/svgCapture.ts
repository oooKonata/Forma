export type SvgCaptureHandler = (
  text: string,
  fileName: string | null,
) => void

const isEditable = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null
  if (!element) return false

  const tag = element.tagName?.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    element.isContentEditable === true
  )
}

const isSvgText = (value: string): boolean => /<svg[\s>]/i.test(value)

const isSvgFile = (file: File): boolean =>
  /svg/i.test(file.type) || /\.svg$/i.test(file.name)

/**
 * Imports an SVG that the user drops or pastes anywhere in the app. The caller
 * decides where it goes; this only recognises the gesture and reads the text.
 */
export const installSvgCapture = (
  handler: SvgCaptureHandler,
): (() => void) => {
  const onDragOver = (event: DragEvent) => {
    const types = Array.from(event.dataTransfer?.types ?? [])
    if (!types.includes('Files')) return

    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  }

  const onDrop = async (event: DragEvent) => {
    const file = event.dataTransfer?.files?.[0]
    if (!file || !isSvgFile(file)) return

    event.preventDefault()
    try {
      handler(await file.text(), file.name)
    } catch {
      // An unreadable file just leaves the current screen alone.
    }
  }

  const onPaste = (event: ClipboardEvent) => {
    if (isEditable(event.target)) return

    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (!isSvgText(text)) return

    event.preventDefault()
    handler(text, null)
  }

  window.addEventListener('dragover', onDragOver)
  window.addEventListener('drop', onDrop)
  window.addEventListener('paste', onPaste)

  return () => {
    window.removeEventListener('dragover', onDragOver)
    window.removeEventListener('drop', onDrop)
    window.removeEventListener('paste', onPaste)
  }
}
