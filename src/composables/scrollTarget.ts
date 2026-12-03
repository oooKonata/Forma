import { inject, type InjectionKey } from 'vue'

/** Lazily reads the element that scrolls the icon library. */
export type ScrollTarget = () => HTMLElement | null

export const libraryScrollKey: InjectionKey<ScrollTarget> = Symbol('library-scroll')

export const useLibraryScroll = (): ScrollTarget => inject(libraryScrollKey, () => null)
