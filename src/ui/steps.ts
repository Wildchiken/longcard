import { create } from 'zustand'
import { flushSync } from 'react-dom'
import { continueWriting, goTo } from '../editor/place'

// Writing, looking at the picture, and a sheet on top of either are steps in
// the browser's own history. So the Back button and the swipe from the edge of
// a phone go one step back instead of out of the app, and a reload stays where
// it was.

export type SheetName = 'docs' | 'tune' | 'save' | 'styles' | 'reader' | 'pages'

interface Step {
  /** the picture, not the text (where only one of them is on screen) */
  look: boolean
  sheet: SheetName | null
}

const here = (): Step => ({ look: !!history.state?.look, sheet: history.state?.sheet ?? null })

export const useStep = create<Step>(here)

/** on the way back: the browser takes a moment, and a second tap must not count */
let leaving = false
addEventListener('popstate', (e) => {
  leaving = false
  // a swipe from the edge of the screen has moved the page already: do not do it again
  if (e.hasUAVisualTransition) {
    const page = document.documentElement
    page.dataset.still = ''
    setTimeout(() => delete page.dataset.still, 300)
  }
  useStep.setState(here())
})

function forward(to: Partial<Step>) {
  const next = { ...useStep.getState(), ...to }
  history.pushState(next, '')
  useStep.setState(next)
}

function backBy(steps: number) {
  if (leaving || !steps) return
  leaving = true
  history.go(-steps)
}

export const look = () => forward({ look: true, sheet: null })
export const openSheet = (sheet: SheetName) => useStep.getState().sheet !== sheet && forward({ sheet })
export const closeSheet = () => backBy(useStep.getState().sheet ? 1 : 0)
export const write = () => {
  const { look, sheet } = useStep.getState()
  backBy((look ? 1 : 0) + (sheet ? 1 : 0))
}

/** Focus inside the tap, while the browser still allows the soft keyboard. */
export function editParagraph(block: string | null, beside = false) {
  const focus = () => (block === null ? continueWriting() : goTo(block))
  if (beside) return focus()
  const root = document.documentElement
  root.dataset.jump = ''
  write()
  flushSync(() => useStep.setState({ look: false, sheet: null }))
  focus()
  requestAnimationFrame(() => delete root.dataset.jump)
}
