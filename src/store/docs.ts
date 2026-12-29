import { create } from 'zustand'
import { docTitle } from '../engine/parse'
import { DEFAULT_SETTINGS, type DocSettings } from '../engine/types'
import { translate, useLang } from '../i18n'
import type { StyleSpec } from '../style/spec'
import { deleteDoc, dropImages, listDocs, onOtherTab, StoreError, uid, updateDoc, type Doc, type Trouble } from './db'
import { imageIds } from './imageids'
import { local } from './local'
import { knows, merge, type Draft } from './merge'
import { goodSettings } from './read'
import { SAMPLE_EN, SAMPLE_ZH, sampleFor } from './sample'
import { defaultStyle, useStyles } from './styles'
import { allUnsaved, alone, keepLeft, leftBehind, onLeft, putUnsaved } from './unsaved'

const LAST_KEY = 'lc.lastDoc'
const DEFAULTS_KEY = 'lc.defaults'
const DAY = 86_400_000

/** Deleted texts stay in the bin this long. */
export const BIN_DAYS = 30

let pullEditor = () => {}
export const readEditor = () => pullEditor()
/**
 * The editor reads itself only a moment after a key. It is asked for the last
 * words here before the page closes, or another text takes their place.
 */
export const onHandOver = (f: () => void) => void (pullEditor = f)

type Carry = Pick<DocSettings, 'mode' | 'ratio' | 'bookPaper' | 'bookMargin' | 'bookGuides' | 'bookBalance' | 'signature' | 'showSignature' | 'pageNumbers' | 'cover' | 'showDate' | 'watermark'>

function savedDefaults(): Partial<Carry> {
  try {
    return goodSettings(JSON.parse(local.get(DEFAULTS_KEY) || '{}'))
  } catch {
    return {}
  }
}

function rememberDefaults(s: DocSettings) {
  // new documents keep your signature, watermark and output choices
  const { mode, ratio, bookPaper, bookMargin, bookGuides, bookBalance, signature, showSignature, pageNumbers, cover, showDate, watermark } = s
  local.set(DEFAULTS_KEY, JSON.stringify({ mode, ratio, bookPaper, bookMargin, bookGuides, bookBalance, signature, showSignature, pageNumbers, cover, showDate, watermark }))
}

function makeDoc(content: string): Doc {
  const now = Date.now()
  return {
    id: uid(),
    title: docTitle(content),
    content,
    settings: { ...DEFAULT_SETTINGS, ...savedDefaults(), ...defaultStyle() },
    createdAt: now,
    updatedAt: now,
  }
}

type Initial = { title?: string; settings?: Partial<DocSettings> }

interface State {
  ready: boolean
  doc: Doc | null
  /** goes up when another text is opened, but not when the open one goes on under a new id: somebody is writing in it */
  opened: number
  docs: Doc[]
  /** deleted texts, newest first */
  bin: Doc[]
  /** something is not in the database yet */
  dirty: boolean
  /** why it is not, after a try; `unread`: not even the texts of before can be read */
  saveFailed: Trouble | 'unread' | false
  /** how often two tabs had changed the same words, and both versions were kept */
  bothKept: number
  init: () => Promise<void>
  open: (id: string) => Promise<void>
  create: (content?: string, initial?: Initial) => Promise<void>
  duplicate: (id: string) => Promise<void>
  /** Move to the bin. Resolves to false when there was nothing in it to keep. */
  remove: (id: string) => Promise<boolean>
  restore: (id: string) => Promise<void>
  erase: (id: string) => Promise<void>
  /** Read everything from the store again, after a backup or another tab put something there. */
  reload: () => Promise<void>
  /** Without an id, of the text that is open. */
  setContent: (content: string, id?: string) => void
  setSettings: (patch: Partial<DocSettings>) => void
  /** Put stored pictures at the end of a text, open or not. */
  append: (id: string, pictures: string[]) => void
  /** Save now. False when something could not be saved. */
  flush: () => Promise<boolean>
}

export const useDocs = create<State>((_, get) => ({
  ready: false,
  doc: null,
  opened: 0,
  docs: [],
  bin: [],
  dirty: false,
  saveFailed: false,
  bothKept: 0,

  async init() {
    if (started) return
    started = true
    const leave = () => {
      void get().flush()
      rescue()
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('blur', () => void get().flush())
    window.addEventListener('pageshow', (e) => e.persisted && void get().reload())
    // a page that was killed in the window beside this one could not say so
    window.addEventListener('focus', () => void get().reload())
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? leave() : void get().reload()))
    window.addEventListener('beforeunload', (e) => !rescue() && e.preventDefault())
    onOtherTab(() => document.visibilityState === 'visible' && void get().reload())
    onLeft(() => void get().reload())
    await get().flush()
    if (read) local.set(LAST_KEY, get().doc!.id)
    setTimeout(tidyUp, 5000)
  },

  async open(id) {
    readEditor()
    if (!get().docs.some((d) => d.id === id)) return
    local.set(LAST_KEY, id)
    show(id)
    await get().flush()
  },

  async create(content = '', initial) {
    const d = makeDoc(content)
    // Imported documents have their own settings. Keep the author's defaults.
    if (initial?.settings) d.settings = { ...d.settings, ...initial.settings }
    if (initial?.title) d.title = initial.title
    change(d)
    await get().open(d.id)
  },

  async duplicate(id) {
    const from = texts.get(id)
    if (!from) return
    const now = Date.now()
    // until its words change, and with them its title
    const { lang } = useLang.getState()
    const title = translate(lang, 'copyOf', { title: from.title || translate(lang, 'untitled') })
    const d: Doc = { ...from, id: uid(), title, createdAt: now, updatedAt: now }
    change(d)
    await get().open(d.id)
  },

  async remove(id) {
    readEditor()
    const gone = texts.get(id)
    if (!gone) return false
    const keep = !!gone.content.trim()
    if (keep) change({ ...gone, deletedAt: Date.now() })
    else forget(gone)
    await get().flush()
    return keep
  },

  async restore(id) {
    const d = texts.get(id)
    if (!d) return
    // a version of its own: a tab that still shows it in the bin cannot erase it now
    change({ ...d, deletedAt: undefined, updatedAt: d.updatedAt + 1 })
    await get().open(id)
  },

  async erase(id) {
    const d = texts.get(id)
    if (!d) return
    forget(d)
    await get().flush()
  },

  async reload() {
    await inTurn(follow).catch(() => undefined)
  },

  setContent(content, id) {
    const doc = id ? texts.get(id) : get().doc
    if (doc) write(doc, content)
  },

  setSettings(patch) {
    readEditor()
    const doc = get().doc
    if (!doc) return
    const settings = { ...doc.settings, ...patch }
    rememberDefaults(settings)
    change({ ...doc, settings, updatedAt: stamp(doc) })
  },

  append(id, pictures) {
    readEditor()
    const doc = texts.get(id)
    if (doc) write(doc, [doc.content.trimEnd(), ...pictures.map((p) => `![](lc:${p})`)].filter(Boolean).join('\n\n') + '\n')
  },

  flush() {
    readEditor()
    clearTimeout(timer)
    since = 0
    return (saving ??= inTurn(() => {
      saving = null
      return save()
    }))
  },
}))

// ── what is here ──
//
// What people see is what they have: the texts live in memory, and the database
// follows. Whatever it does not hold yet is a draft, and no draft is let go of
// before it is stored, whichever text is open by then. A draft whose text is
// gone means that the database still has to forget it.

let texts = new Map<string, Doc>()
const drafts = new Map<string, Draft>()
/** the fullest version of a text since the page was opened */
const fullest = new Map<string, Doc>()

let started = false
/** the database has been read: `texts` are all there are */
let read = false

/** Show what there is, and one text to write in: this one, the last one, the newest, or a new one. `same`: the open one, under a new id. */
function show(id = useDocs.getState().doc?.id, same = false) {
  const all = [...texts.values()]
  const bin = all.filter((d) => d.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!)
  const docs = all.filter((d) => !d.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt)
  const last = local.get(LAST_KEY)
  if (!docs.length) {
    const d = makeDoc(all.length || last ? '' : sampleFor(useLang.getState().lang))
    texts.set(d.id, d)
    // as long as the database has not been read, it may turn out not to be needed
    if (read) drafts.set(d.id, draftOf())
    docs.push(d)
  }
  const doc = docs.find((d) => d.id === id) ?? docs.find((d) => d.id === last) ?? docs[0]
  useDocs.setState((was) => ({ ready: true, doc, opened: was.opened + Number(!same && doc.id !== was.doc?.id), docs, bin, dirty: drafts.size > 0 }))
}

const draftOf = (base?: Doc, tried: number[] = []): Draft => ({ base, tried, other: uid() })

function change(doc: Doc) {
  if (!drafts.has(doc.id)) drafts.set(doc.id, draftOf(texts.get(doc.id)))
  texts.set(doc.id, doc)
  // before anything is drawn: a page that is closed while it is busy hears nothing of it
  rescue()
  show()
  keepStorage()
  saveSoon()
}

function forget(doc: Doc) {
  const was = drafts.get(doc.id)
  drafts.set(doc.id, draftOf(doc, [...(was?.tried ?? []), was?.base?.updatedAt ?? 0]))
  texts.delete(doc.id)
  show()
}

/** Later than before, even if the clock was wrong then; and two tabs never have the same, or one would take the other's words for its own. */
const stamp = ({ updatedAt }: Doc) => Math.max(Date.now(), updatedAt + 1) + Math.random()

function write(doc: Doc, content: string) {
  if (doc.content === content) return
  const was = fullest.get(doc.id)
  const full = was && was.content.length > doc.content.length ? was : doc
  const lost = full.content.length > 100 && content.length * 2 < full.content.length
  if (lost) keepBefore(full)
  if (lost) fullest.delete(doc.id)
  else fullest.set(doc.id, full)
  change({ ...doc, content, title: docTitle(content), updatedAt: stamp(doc) })
}

/** ⌘Z does not outlive the page: a text that loses most of its words is kept in the bin as it was, unless all of them are there already. */
function keepBefore(doc: Doc) {
  const words = doc.content.trim()
  if ([SAMPLE_ZH, SAMPLE_EN].includes(doc.content) || [...texts.values()].some((d) => d.deletedAt && d.content.includes(words))) return
  const { lang } = useLang.getState()
  change({ ...doc, id: uid(), title: translate(lang, 'beforeChange', { title: doc.title || translate(lang, 'untitled') }), deletedAt: Date.now() })
}

let askedToKeep = false
/** Ask the browser not to clear the texts when the disk runs low. */
function keepStorage() {
  if (askedToKeep) return
  askedToKeep = true
  void navigator.storage?.persist?.().catch(() => undefined)
}

// ── and the database ──

let timer: ReturnType<typeof setTimeout> | undefined
/** when the first change came that no save has seen yet */
let since = 0
let saving: Promise<boolean> | null = null

function saveIn(ms: number) {
  clearTimeout(timer)
  timer = setTimeout(useDocs.getState().flush, ms)
}

/** When the typing pauses; but it does not wait long for that. */
function saveSoon() {
  since ||= Date.now()
  saveIn(Math.max(0, Math.min(600, since + 2000 - Date.now())))
}

let last: Promise<unknown> = Promise.resolve()
/** One after the other: a list that is read while something is stored would be out of date. */
function inTurn<T>(f: () => Promise<T>): Promise<T> {
  const p = last.then(f)
  last = p.catch(() => undefined)
  return p
}

const reason = (e: unknown): Trouble => (e instanceof StoreError ? e.why : 'other')
const sameVersion = (a: Doc | undefined, b: Doc) => a?.updatedAt === b.updatedAt && a.deletedAt === b.deletedAt

async function save(): Promise<boolean> {
  let why: State['saveFailed'] = false
  if (!read) {
    try {
      await follow()
    } catch (e) {
      why = reason(e) === 'other' ? 'unread' : reason(e)
    }
  }
  // deleting comes first: it makes room
  for (const id of read ? [...drafts.keys()].sort((a, b) => Number(texts.has(a)) - Number(texts.has(b))) : []) {
    try {
      await (texts.has(id) ? store(id) : drop(id))
    } catch (e) {
      why = reason(e)
      // a shorter text may still fit; but nobody has to wait for each of them
      if (why !== 'full') break
    }
  }
  rescue()
  if (why) {
    since = 0
    saveIn(10_000)
  }
  useDocs.setState({ saveFailed: why, dirty: drafts.size > 0 })
  // what had to wait for this
  if (!why && (await leftBehind()).length) void useDocs.getState().reload()
  return !why
}

async function store(id: string) {
  const draft = drafts.get(id)!
  const mine = texts.get(id)!
  draft.tried.push(mine.updatedAt)
  const { now, next } = await updateDoc(id, (now) => merge(mine, draft, now))
  readEditor()
  const left = texts.get(id)
  if (!left || drafts.get(id) !== draft) return // deleted for good meanwhile
  drafts.delete(id)
  if (now) texts.set(id, now)
  texts.set(next.id, next)
  // typing may have gone on while this was being written
  const here = left === mine ? next : merge(left, draft, now)
  if (here !== next) {
    drafts.set(here.id, draftOf(texts.get(here.id)))
    texts.set(here.id, here)
  }
  const open = useDocs.getState().doc?.id === id
  if (texts.has(draft.other)) {
    sayBothKept()
    if (open) local.set(LAST_KEY, here.id)
  }
  show(open ? here.id : undefined, open)
}

async function drop(id: string) {
  const draft = drafts.get(id)!
  const gone = await deleteDoc(id, (now) => knows(draft, now))
  drafts.delete(id)
  // another tab has worked on it since: here it is again
  if (!gone) return follow()
  // a picture that stays behind is found at the next start
  await dropImages(mentioned(), Infinity, imageIds(draft.base!.content)).catch(() => undefined)
}

const sayBothKept = () => useDocs.setState((s) => ({ bothKept: s.bothKept + 1 }))

/** Take over what is stored, except where something newer is here. */
async function follow() {
  let stored: Doc[] | undefined
  try {
    stored = await listDocs()
  } finally {
    const left = await leftBehind()
    // nothing waits from here on: a word typed in between would seem to be based on what has not been shown yet
    readEditor()
    if (stored) replace(stored)
    adopt(left)
    show()
    if (!since && (drafts.size || useDocs.getState().saveFailed)) saveSoon()
  }
}

function replace(stored: Doc[]) {
  // nobody can delete everything: the database has been cleared, and what is here goes back
  if (!stored.length) for (const [id, base] of texts) if (!drafts.has(id)) drafts.set(id, draftOf(base))
  const all = new Map<string, Doc>()
  for (const id of drafts.keys()) if (texts.has(id)) all.set(id, texts.get(id)!)
  for (const d of stored) {
    const here = texts.get(d.id)
    if (!drafts.has(d.id)) all.set(d.id, sameVersion(here, d) ? here! : d)
  }
  texts = all
  // the page started without the database, so without its fonts
  if (!read && useDocs.getState().ready) void useStyles.getState().loadFonts()
  read = true
}

// ── pages that go away ──

/** Put the drafts where the next page finds them, however this one ends. False when there is no room for them. */
const rescue = (): boolean =>
  putUnsaved(
    [...drafts].flatMap(([id, draft]) => {
      const doc = texts.get(id)
      return doc ? { ...draft, doc, tried: [...draft.tried, doc.updatedAt] } : []
    }),
  )

/** Take over what pages that are gone have left behind; of a text that is not stored here either, once it is. */
function adopt(found: Awaited<ReturnType<typeof leftBehind>>) {
  for (const { key, list } of found) {
    keepLeft(
      key,
      list.filter(({ doc, ...draft }) => drafts.has(doc.id) || drafts.has(draft.other) || take(doc, draft)),
    )
  }
  if (found.length) rescue()
}

function take(doc: Doc, draft: Draft): void {
  // it may have become a text of its own just when its page was closed
  if (texts.has(draft.other)) [doc.id, draft.other] = [draft.other, uid()]
  const now = texts.get(doc.id)
  if (sameVersion(now, doc)) return
  const next = merge(doc, draft, now ?? null)
  if (next.id !== doc.id) sayBothKept()
  drafts.set(next.id, next.id === doc.id ? { ...draft, base: now ?? draft.base } : draftOf())
  texts.set(next.id, next)
}

// ── housekeeping ──

/** Everything that may name a picture and is not in the database yet. */
const mentioned = () => JSON.stringify([...texts.values()]) + allUnsaved()

/** Texts that have been in the bin for long, and pictures no text uses. */
async function tidyUp() {
  const { bin, flush } = useDocs.getState()
  for (const d of bin) if (d.deletedAt! < Date.now() - BIN_DAYS * DAY) forget(d)
  await flush()
  // in another tab ⌘Z can still bring a picture back
  if (await alone()) await inTurn(() => dropImages(mentioned(), Date.now() - DAY)).catch(() => undefined)
}

/** How many texts and templates are set in this uploaded font. */
export function fontUsers(id: string): number {
  const used = (s: StyleSpec) => Object.values(s.fonts).some((f) => f === `custom:${id}`)
  const { docs } = useDocs.getState()
  return docs.filter((d) => used(d.settings.style)).length + useStyles.getState().templates.filter((t) => used(t.spec)).length
}
