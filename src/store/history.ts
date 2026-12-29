import { create } from 'zustand'
import type { DocSettings } from '../engine/types'
import type { Doc } from './db'
import { readEditor, useDocs } from './docs'

// One undo for everything: words, card breaks, style, colours, sizes. The
// browser's own only knows what was typed, and once the text has been changed
// from anywhere else it puts words back in the wrong place, even those of
// another text.

type Step = Pick<Doc, 'content' | 'settings'>

const MOST = 100
/** typing goes into one step until there is a pause this long, in ms */
const PAUSE = 600
/** … or until it has gone on for this long */
const LONG = 5000

const past = new Map<string, { undo: Step[]; redo: Step[] }>()
const of = (id: string) => past.get(id) ?? past.set(id, { undo: [], redo: [] }).get(id)!

/** The step that is still growing. */
let growing: { kind: string; since: number; last: number } | null = null
/** A step is being taken, not made. */
let stepping = false

export const useHistory = create(() => ({ undo: false, redo: false }))
const tell = (id: string) => useHistory.setState({ undo: !!of(id).undo.length, redo: !!of(id).redo.length })

/** Name and watermark are typed in fields that have an undo of their own. */
const FIELDS: (keyof DocSettings)[] = ['signature', 'showSignature', 'watermark']

function kindOf(a: Doc, b: Doc) {
  if (a.content !== b.content) return 'text'
  const changed = (Object.keys(b.settings) as (keyof DocSettings)[]).filter((k) => a.settings[k] !== b.settings[k] && !FIELDS.includes(k))
  return changed.length ? changed.join() + b.settings.styleId : ''
}

useDocs.subscribe(({ doc }, { doc: was }) => {
  if (!doc || doc === was || stepping) return
  if (doc.id !== was?.id) {
    growing = null
    return tell(doc.id)
  }
  const kind = kindOf(was, doc)
  if (!kind) return
  const now = Date.now()
  if (growing?.kind === kind && now - growing.last < PAUSE && now - growing.since < LONG) {
    growing.last = now
    return
  }
  growing = { kind, since: now, last: now }
  const { undo, redo } = of(doc.id)
  undo.push({ content: was.content, settings: was.settings })
  if (undo.length > MOST) undo.shift()
  redo.length = 0
  tell(doc.id)
})

/** What is done next is a step of its own. */
export const newStep = () => void (growing = null)

export function step(way: 'undo' | 'redo') {
  // The most recent input may still be waiting for the editor's 30 ms timer.
  // Take it before deciding which action an undo or redo should apply to.
  readEditor()
  const { doc, setContent, setSettings } = useDocs.getState()
  const to = doc && of(doc.id)[way].pop()
  if (!to) return
  of(doc.id)[way === 'undo' ? 'redo' : 'undo'].push({ content: doc.content, settings: doc.settings })
  growing = null
  stepping = true
  setContent(to.content)
  const { signature, showSignature, watermark } = doc.settings
  // what was not set then is not set now, either
  setSettings({ tuned: undefined, notTitle: undefined, ...to.settings, signature, showSignature, watermark })
  stepping = false
  tell(doc.id)
}

/** Where a change from one text to the next one ends. */
export function endOfChange(was: string, now: string) {
  let same = 0
  const most = Math.min(was.length, now.length)
  let from = 0
  while (from < most && was[from] === now[from]) from++
  while (same < most - from && was[was.length - 1 - same] === now[now.length - 1 - same]) same++
  return now.length - same
}
