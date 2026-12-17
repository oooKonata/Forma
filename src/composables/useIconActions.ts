import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import type { LibraryIcon } from '@/types/icon'
import { writeClipboard } from '@/utils/clipboard'
import { downloadSvg } from '@/utils/download'
import { resolveIconChannels } from '@/utils/icon-channels'
import { makeSvg } from '@/utils/svg'
import { normalizeSvgMarkup } from '@/utils/svg-normalize'

export const useIconActions = (
  icon: Readonly<Ref<LibraryIcon | null>>,
) => {
  const settings = useSettingsStore()
  const copied = ref(false)
  let resetTimer: number | undefined

  const currentSvg = () => {
    const current = icon.value
    if (!current) return null

    const channels = resolveIconChannels(
      current.custom ?? { paint: 'stroke' },
    )
    return {
      name: current.name,
      svg: normalizeSvgMarkup(makeSvg(
        current.nodes,
        {
          color: current.custom?.strokeColor ?? settings.color,
          fillColor: current.custom?.fillColor ?? current.custom?.strokeColor ?? settings.color,
          strokeColor: current.custom?.strokeColor ?? current.custom?.fillColor ?? settings.color,
          fillOpacity: current.custom?.fillOpacity ?? 1,
          strokeOpacity: current.custom?.strokeOpacity ?? 1,
          fillActive: channels.fillActive,
          strokeActive: channels.strokeActive,
          size: settings.size,
          strokeWidth: current.custom?.strokeWidth ?? settings.strokeWidth,
        },
        current.custom?.paint ?? 'stroke',
      )),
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
    } catch {
      copied.value = false
    }
  }

  const download = () => {
    const current = currentSvg()
    if (!current) return

    downloadSvg(`${current.name}.svg`, current.svg)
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
