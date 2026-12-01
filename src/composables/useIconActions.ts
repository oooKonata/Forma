import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { useToastStore } from '@/stores/toast'
import type { LibraryIcon } from '@/types/icon'
import { writeClipboard } from '@/utils/clipboard'
import { downloadSvg } from '@/utils/download'
import { makeSvg } from '@/utils/svg'

export const useIconActions = (
  icon: Readonly<Ref<LibraryIcon | null>>,
) => {
  const settings = useSettingsStore()
  const toast = useToastStore()
  const copied = ref(false)
  let resetTimer: number | undefined

  const currentSvg = () => {
    const current = icon.value
    if (!current) return null

    return {
      name: current.name,
      svg: makeSvg(current.nodes, {
        color: settings.color,
        size: settings.size,
        strokeWidth: settings.strokeWidth,
      }),
    }
  }

  const copy = async () => {
    const current = currentSvg()
    if (!current) return

    try {
      await writeClipboard(current.svg)
      copied.value = true
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        copied.value = false
      }, 1400)
      toast.show('Copied')
    } catch {
      toast.show('Could not copy')
    }
  }

  const download = () => {
    const current = currentSvg()
    if (!current) return

    downloadSvg(`${current.name}.svg`, current.svg)
    toast.show('Saved')
  }

  watch(icon, () => {
    window.clearTimeout(resetTimer)
    copied.value = false
  })

  onBeforeUnmount(() => {
    window.clearTimeout(resetTimer)
  })

  return {
    copied,
    copy,
    download,
  }
}
