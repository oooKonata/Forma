import { ref } from 'vue'
import { defineStore } from 'pinia'

type Toast = {
  id: number
  text: string
}

export const useToastStore = defineStore('toast', () => {
  const current = ref<Toast | null>(null)
  let timer: number | undefined
  let counter = 0

  const show = (text: string) => {
    window.clearTimeout(timer)
    counter += 1
    current.value = { id: counter, text }
    timer = window.setTimeout(() => {
      current.value = null
    }, 1800)
  }

  const clear = () => {
    window.clearTimeout(timer)
    current.value = null
  }

  return {
    current,
    show,
    clear,
  }
})
