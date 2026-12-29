import { create } from 'zustand'

// What is open in the preview, for the parts of it that lie far apart.

export type Tab = 'style' | 'color' | 'text' | 'shape'

export const useView = create<{
  /** setting card breaks: the lines are showing */
  breaking: boolean
  /** Card in the phone preview. Saving just this one keeps its original folio. */
  cardIndex: number
  /** phones: which tool is unfolded; the first look at a picture shows the styles */
  tab: Tab | null
}>(() => ({ breaking: false, cardIndex: 0, tab: 'style' }))

export const setBreaking = (breaking: boolean) => useView.setState({ breaking })
export const setTab = (tab: Tab | null) => useView.setState({ tab })
