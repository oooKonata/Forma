import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  watch,
  type Ref,
} from 'vue'

type InfiniteScrollOptions = {
  target: Readonly<Ref<HTMLElement | null>>
  canLoadMore: Readonly<Ref<boolean>>
  revision: Readonly<Ref<number>>
  onLoad: () => void
  rootMargin?: string
}

export const useInfiniteScroll = ({
  target,
  canLoadMore,
  revision,
  onLoad,
  rootMargin = '700px 0px',
}: InfiniteScrollOptions) => {
  let observer: IntersectionObserver | null = null

  const disconnect = () => {
    observer?.disconnect()
    observer = null
  }

  const connect = () => {
    disconnect()

    if (!target.value || !canLoadMore.value) return

    observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoad()
      },
      { rootMargin },
    )

    observer.observe(target.value)
  }

  onMounted(connect)

  watch(
    [canLoadMore, revision],
    async () => {
      await nextTick()
      connect()
    },
    { flush: 'post' },
  )

  onBeforeUnmount(disconnect)
}
