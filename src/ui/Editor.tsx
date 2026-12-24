import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { boxAt, emptyLine, indent, leaveQuote, liftOut, linesOf, selectionIn, setBlock, stateAt, toggleInline, toggleList, toggleQuote, typedMarks, type ListKind, type Tag } from '../editor/format'
import { blockOfPhoto, caretAfter, cutAtCaret, END, gapAtCaret, insertAt, type Gap } from '../editor/gap'
import { domToMd, isMarkdown, mdToHtml, pastedHtml, pastedText } from '../editor/md'
import { hydrate, isPicture, keep, readText, shown as seen } from '../editor/photos'
import { calm, pointAt, surface } from '../editor/place'
import { settle } from '../editor/settle'
import { cellOf, deleteNear, tabFrom } from '../editor/table'
import { autoTitle } from '../engine/render'
import { useLang, useT } from '../i18n'
import { pickStyle, styleFor } from '../store/choose'
import { onHandOver, useDocs } from '../store/docs'
import { endOfChange, newStep, step } from '../store/history'
import { sampleFor } from '../store/sample'
import { presetById } from '../style/presets'
import { charCount } from './count'
import { DeskBar, PhoneBar, type Doing } from './FormatBar'
import { sayDone, useToast } from './hooks'
import { PictureTools } from './PictureTools'
import { fromTheTop } from './sight'
import { hasMouse, useScreen } from './screen'
import { useDrops } from './useDrops'

// A formatted editor: headings look like headings, bold looks bold, and no
// Markdown marks are ever shown. The page is read back as Markdown after every
// change; undo (store/history.ts) puts an older text in its place.

/** Scroll, if need be, so that the line being written can be seen. */
function showCaret(root: HTMLElement) {
  const box = root.closest<HTMLElement>('.rich-scroll')
  const r = selectionIn(root)
  if (!box || !r || document.activeElement !== root) return
  let at = r.getBoundingClientRect()
  // an empty line has no box of its own
  if (!at.height) at = (linesOf(root, r)[0] ?? root).getBoundingClientRect()
  const view = box.getBoundingClientRect()
  const gap = 14
  if (at.bottom > view.bottom - gap) box.scrollTop += Math.min(at.bottom - view.bottom + gap, at.top - view.top - gap)
  else if (at.top < view.top + gap) box.scrollTop -= view.top + gap - at.top
}

function select(r: Range) {
  const sel = getSelection()!
  sel.removeAllRanges()
  sel.addRange(r)
}

/** What was in a paste or a drop, which the browser forgets when the event is over. */
function copyOf(from: DataTransfer) {
  const data = new DataTransfer()
  for (const type of ['text/plain', 'text/html']) {
    const s = from.getData(type)
    if (s) data.setData(type, s)
  }
  for (const f of Array.from(from.files)) data.items.add(f)
  return data
}

/** What a new page is to begin with, until it is there to take it. */
let waiting: DataTransfer | 'caret' | null = null

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const isApple = /Mac|iPhone|iPad/.test(navigator.platform)
const inField = (el: EventTarget | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement

/** `before` and `after`: what else stands in the bar, at its two ends. One for each text (key). */
export function Editor({ before, after }: { before?: ReactNode; after?: ReactNode }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const phone = useScreen() === 'phone'
  const { id, content, settings } = useDocs((s) => s.doc!)
  const alone = useDocs((s) => s.docs.length < 2)
  const toast = useToast((s) => s.show)
  const ref = useRef<HTMLDivElement>(null)
  const picking = useRef<HTMLInputElement>(null)
  const replacing = useRef<HTMLInputElement>(null)
  const opening = useRef<HTMLInputElement>(null)
  /** the text that is on the page */
  const shown = useRef<string | null>(null)
  const timer = useRef(0)
  /** where the caret was last, while something else has the focus */
  const last = useRef<Range | null>(null)
  const composing = useRef(false)
  const [pic, setPic] = useState<HTMLImageElement | null>(null)
  const [tray, setTray] = useState(false)
  const [here, setHere] = useState(() => ({ block: 'P' as Tag, first: false, heads: false, list: null as ListKind | null, quote: false, mark: false, bold: false }))

  const empty = !content.trim()
  // the first short line becomes the title in the picture; show it that way here too
  const titled = !empty && autoTitle(content, settings.style.detail.layout, settings.notTitle) !== content
  const isTitle = titled && here.first && here.block === 'P'
  const sample = alone && content === sampleFor(lang)
  /** for the buttons */
  const state = { ...here, block: isTitle ? ('H1' as Tag) : here.block, bold: here.bold && !here.heads && !isTitle, heads: here.heads || isTitle }

  // ── the page and the text ──

  const lookAround = () => {
    const el = ref.current
    const r = el && selectionIn(el)
    if (!r) return
    last.current = r.cloneRange()
    // a title is bold by itself; what is typed next may be bold before there is a letter of it
    const now = { ...stateAt(el), bold: document.queryCommandState('bold') && !(titled && linesOf(el, r)[0] === el.firstElementChild) }
    setHere((was) => (Object.entries(now).every(([k, v]) => was[k as keyof typeof was] === v) ? was : now))
  }

  /** Read the page back. Not while a word is being composed: that would break it off. */
  const commit = () => {
    clearTimeout(timer.current)
    timer.current = 0
    const el = ref.current
    if (!el || composing.current) return
    settle(el)
    setPic((p) => (p && !el.contains(p) ? null : p))
    const md = domToMd(el)
    shown.current = md
    // by now it may have another id: see `opened` in the store
    useDocs.getState().setContent(md, now.current.id)
    lookAround()
  }
  const soon = () => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(commit, 30)
  }

  // load the text, but never while the change came from here
  useLayoutEffect(() => {
    const el = ref.current!
    const was = shown.current
    if (content === was) return
    el.innerHTML = mdToHtml(content)
    shown.current = content
    setPic(null)
    settle(el)
    void hydrate(el)
    if (was === null) return
    // undone, or changed in the picture: go to where that was
    const [node, offset] = pointAt(el, content, endOfChange(was, content))
    const r = document.createRange()
    r.setStart(node, offset)
    last.current = r
    if (document.activeElement === el) {
      select(r)
      showCaret(el)
    } else if (!el.closest('[inert]')) {
      const line = node instanceof HTMLElement ? node : node.parentElement!
      const box = el.closest('.rich-scroll')!.getBoundingClientRect()
      const { top, bottom } = line.getBoundingClientRect()
      if (bottom < box.top + 20 || top > box.bottom - 20) line.scrollIntoView({ block: 'center' })
    }
  }, [content])

  useEffect(lookAround, [titled]) // eslint-disable-line react-hooks/exhaustive-deps

  // a new page takes what was waiting for it; with a keyboard at hand, writing can begin at once
  useEffect(() => {
    const el = (surface.current = ref.current!)
    document.execCommand('defaultParagraphSeparator', false, 'p')
    if (!content.trim() && (waiting || hasMouse())) {
      el.focus({ preventScroll: true })
      getSelection()!.collapse(el.firstChild, 0)
    }
    const data = waiting
    waiting = null
    if (data && data !== 'caret') void paste(data)
    return () => {
      if (surface.current === el) surface.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * One step: do something to the words that are chosen, or that were before
   * another part of the app had the focus. `f` gives false when there was
   * nothing to do it to.
   */
  const edit = (f: (el: HTMLElement) => boolean | void) => {
    const el = ref.current
    if (!el) return
    if (!selectionIn(el) && last.current && el.contains(last.current.commonAncestorContainer)) select(last.current)
    commit()
    newStep()
    const done = selectionIn(el) ? f(el) : false
    commit()
    newStep()
    if (done === false) return toast(t('tapFirst'))
    if (hasMouse()) el.focus({ preventScroll: true })
    showCaret(el)
  }

  // ── formats ──

  const inCell = (el: HTMLElement) => !!cellOf(selectionIn(el)?.startContainer ?? null)
  /** A cell holds lines of text, no headings or lists. */
  const onLines = (f: (el: HTMLElement) => boolean) => edit((el) => inCell(el) || f(el))

  const block = (tag: Tag) => {
    // it is the title because it looks like one: say that it is not
    if (isTitle && tag === 'P') return useDocs.getState().setSettings({ notTitle: content.trim().split('\n')[0].trim() })
    onLines((el) => liftOut(el, tag) || setBlock(el, tag))
  }
  const doing: Doing = {
    block,
    bold: () => !state.heads && edit((el) => (selectionIn(el)!.collapsed ? document.execCommand('bold') : toggleInline(el, 'b') || undefined)),
    mark: () => edit((el) => void (toggleInline(el, 'mark') || toast(t('selectFirst')))),
    quote: () => onLines(toggleQuote),
    list: (kind) => onLines((el) => toggleList(el, kind)),
    divider: () => alone_('hr'),
    pageBreak: () => alone_('break'),
    photos: () => picking.current?.click(),
  }
  /** A divider or a break: where the caret is, even in the middle of a paragraph. */
  const alone_ = (what: 'hr' | 'break') =>
    edit((el) => {
      const hr = document.createElement('hr')
      if (what === 'break') hr.dataset.break = '1'
      insertAt(el, cutAtCaret(el), [hr])
      caretAfter(hr)
    })

  // ── photographs ──

  const addPhotos = async (files: File[], gap?: Gap) => {
    const el = ref.current!
    gap ??= selectionIn(el) || (last.current && el.contains(last.current.startContainer)) ? gapAtCaret(el, selectionIn(el) ?? last.current) : END
    if (files.length > 1) toast(t('addingPhotos'))
    const ids: string[] = []
    let why = null
    for (const f of files) {
      const r = await keep(f)
      if ('id' in r) ids.push(r.id)
      else why = r.why
    }
    if (why) toast(t(why))
    if (!ids.length) return
    // the text may have been left meanwhile
    if (!ref.current) return useDocs.getState().append(now.current.id, ids)
    const photos = ids.map((x) => {
      const p = document.createElement('p')
      p.append(Object.assign(document.createElement('img'), { alt: '' }))
      p.querySelector('img')!.dataset.lc = x
      return p
    })
    commit()
    newStep()
    insertAt(el, gap, photos)
    if (document.activeElement === el) caretAfter(photos[photos.length - 1])
    commit()
    newStep()
    await hydrate(el)
    const img = photos[0].querySelector('img')!
    await seen(img)
    img.scrollIntoView({ block: 'center', behavior: calm() })
    if (!why) sayDone(t('photosAdded', { n: ids.length }), t('undo'))
  }

  const change = (f: () => void) => {
    commit()
    newStep()
    f()
    commit()
    newStep()
  }
  const setData = (img: HTMLImageElement, key: 'size' | 'cap', value: string) => {
    if (value) img.dataset[key] = value
    else delete img.dataset[key]
    commit()
  }
  const swap = async (img: HTMLImageElement, f: File) => {
    const r = await keep(f)
    if (!('id' in r)) return toast(t(r.why))
    if (!img.isConnected) return
    change(() => (img.dataset.lc = r.id))
    void hydrate(ref.current!)
    sayDone(t('imgReplaced'), t('undo'))
  }
  const drop = (img: HTMLImageElement) => {
    setPic(null)
    change(() => blockOfPhoto(img).remove())
    sayDone(t('photoDeleted'), t('undo'))
  }

  // mark the chosen picture, and let go of it with Escape
  useEffect(() => {
    if (!pic) return
    pic.dataset.on = '1'
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPic(null)
      else if (/^(?:Backspace|Delete)$/.test(e.key) && !inField(e.target)) {
        e.preventDefault()
        drop(pic)
      }
    }
    addEventListener('keydown', k)
    return () => {
      delete pic.dataset.on
      removeEventListener('keydown', k)
    }
  }, [pic]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── pasting, and files ──

  /** A text just arrived on an empty page: say so if another style is made for it. */
  const offerStyle = () =>
    setTimeout(() => {
      const d = useDocs.getState().doc
      const to = d && styleFor(d.content, d.settings.styleId)
      const p = to && presetById(to)
      if (!p) return
      const why = t(({ steps: 'whySteps', essay: 'whyEssay', vertical: 'whyVertical', line: 'whyLine', book: 'whyBook', talk: 'whyTalk', list: 'whyList', collage: 'whyCollage', excerpt: 'whyExcerpt', marked: 'whyMarked', note: 'whyNote', letter: 'whyLetter', diary: 'whyDiary', review: 'whyReview', year: 'whyYear', invite: 'whyInvite', recipe: 'whyRecipe', entry: 'whyEntry', trip: 'whyTrip', caption: 'whyCaption', roll: 'whyRoll', film: 'whyFilm', tiles: 'whyTiles' } as const)[to])
      toast(t('tryStyle', { why, name: p[useLang.getState().lang] }), { label: t('useIt'), run: () => pickStyle(p.id, p.spec) })
    }, 200)

  /** A text that fills an empty page is looked at from its beginning; the caret stays at its end. */
  const arrived = (whole = true) => {
    fromTheTop()
    ref.current!.closest('.rich-scroll')!.scrollTop = 0
    if (whole) offerStyle()
  }

  /** With no caret anywhere, at the end. */
  const caretSomewhere = (el: HTMLElement) => {
    if (selectionIn(el)) return
    if (last.current && el.contains(last.current.commonAncestorContainer)) return select(last.current)
    const line = emptyLine()
    insertAt(el, END, [line])
    getSelection()!.collapse(line, 0)
  }
  /** The caret goes on under a table, not in its last cell. */
  const insert = (html: string) => {
    const el = ref.current
    if (!el) return
    change(() => {
      caretSomewhere(el)
      document.execCommand('insertHTML', false, html.replace(/<\/table>$/, '$&<p><br></p>'))
    })
    showCaret(el)
  }

  const paste = async (data: DataTransfer) => {
    const el = ref.current!
    const fresh = !domToMd(el).trim()
    const files = Array.from(data.files)
    const text = data.getData('text/plain')
    const cell = inCell(el)
    const from = data.getData('text/html')
    const rich = from && !cell ? pastedHtml(from, text, fresh) : null
    if (rich) {
      let { html, lost } = rich
      for (let i = 0; i < rich.images.length; i++) {
        const blob = await fetch(rich.images[i]).then((r) => r.blob(), () => null)
        const r = blob && (await keep(blob))
        const name = r && 'id' in r ? r.id : null
        if (!name) lost++
        html = name ? html.replaceAll(`paste-${i}"`, `${name}"`) : html.replace(new RegExp(`<img[^>]*paste-${i}"[^>]*>`, 'g'), '')
      }
      insert(html)
      if (ref.current) void hydrate(ref.current)
      if (fresh && ref.current) arrived(!lost)
      if (lost) toast(t('pasteLost', { n: lost }))
      return
    }
    // Word and Excel add a picture of the text: take it only when there is no text
    if (files.some(isPicture) && (!text.trim() || /^\s*https?:\S+\s*$/.test(text))) return addPhotos(files.filter(isPicture))
    if (files.length && !text.trim()) return openTexts(files)
    // one line goes into the line where the caret is; anything longer comes in as it was meant
    const line = text.replace(/^(?:\s*[\r\n])+|[\r\n]\s*$/g, '')
    if (!line.trim()) return
    if (!/[\r\n]/.test(line) && (cell || !isMarkdown(line)))
      change(() => {
        caretSomewhere(el)
        document.execCommand('insertText', false, line)
      })
    else insert(cell ? line.split(/\s*[\r\n]+\s*/).map(escapeHtml).join('<br>') : mdToHtml(pastedText(text, fresh)))
    if (fresh) arrived()
  }

  /** A page of one's own instead of the sample, which can always be had again. */
  const instead = async (data: DataTransfer | 'caret') => {
    waiting = data
    await useDocs.getState().create()
    if (sample) await useDocs.getState().erase(id)
  }

  /** Read the clipboard, formatting included; null when the browser will not have it. */
  const clipboard = async () => {
    const data = new DataTransfer()
    try {
      if (navigator.clipboard.read) {
        for (const item of await navigator.clipboard.read())
          for (const type of item.types) {
            const blob = await item.getType(type)
            if (type.startsWith('text/')) data.setData(type, await blob.text())
            else if (type.startsWith('image/')) data.items.add(new File([blob], 'image', { type }))
          }
      } else data.setData('text/plain', await navigator.clipboard.readText())
    } catch {
      return null
    }
    return data
  }
  const pasteButton = async () => {
    const data = await clipboard()
    const nothing = data && !data.getData('text/plain').trim() && !data.getData('text/html').trim() && !data.files.length
    if (data && !nothing) return sample ? instead(data) : paste(data)
    if (sample) await instead('caret')
    else ref.current?.focus()
    toast(nothing ? t('clipEmpty') : hasMouse() ? t('pressPaste', { key: isApple ? '⌘V' : 'Ctrl+V' }) : t('holdPaste'))
  }

  /** .txt and .md: each a text of its own. */
  const openTexts = async (files: File[]) => {
    const texts = files.filter((f) => /^text\/(?:plain|markdown)$/.test(f.type) || /\.(?:txt|md|markdown)$/i.test(f.name))
    if (!texts.length) return toast(t('fileBad'))
    const { create, setContent, erase } = useDocs.getState()
    for (const f of texts.reverse()) {
      const md = pastedText(await readText(f), true)
      if (!md.trim()) continue
      if (texts.length === 1 && empty) setContent(md, id)
      else await create(md)
    }
    if (sample) await erase(id)
    offerStyle()
  }

  const hover = useDrops(ref, {
    photos: (files, gap) => void addPhotos(files, gap),
    texts: (files) => void openTexts(files),
    words: (data, gap) => {
      const el = ref.current!
      const line = emptyLine()
      insertAt(el, gap, [line])
      getSelection()!.collapse(line, 0)
      void paste(copyOf(data))
    },
    move: (img, gap) => {
      const p = blockOfPhoto(img)
      if (gap.line === p) return
      change(() => {
        p.remove()
        insertAt(ref.current!, gap, [p])
      })
    },
  })

  // ── keys ──

  /** Backspace and Delete beside a table (see table.ts); true when that was all. */
  const deleted = (e: { preventDefault: () => void }, back: boolean) => {
    const el = ref.current!
    const r = selectionIn(el)
    if (!r || !deleteNear(r, el, back)) return false
    e.preventDefault()
    soon()
    return true
  }

  // what the browser is about to do: phones name no key in keydown, only here
  const intent = (e: InputEvent) => {
    const el = ref.current!
    if (/^history/.test(e.inputType)) {
      e.preventDefault()
      return step(e.inputType === 'historyUndo' ? 'undo' : 'redo')
    }
    if (e.isComposing) return
    const away = /^delete.*(Backward|Forward)$|^deleteByCut$/.exec(e.inputType)
    if (away) return void deleted(e, away[1] === 'Backward')
    if (e.inputType === 'insertText' && e.data === ' ') {
      const was = shown.current
      if (!typedMarks(el)) return
      e.preventDefault()
      // one undo gives the marks back as they were typed
      if (was !== null) newStep()
      commit()
      newStep()
    } else if (e.inputType === 'insertParagraph' && leaveQuote(el)) {
      e.preventDefault()
      commit()
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const el = ref.current!
    if (e.isComposing) return
    const mod = isApple ? e.metaKey : e.ctrlKey
    const key = e.key.toLowerCase()
    // with ⌥ held a Mac reports another character
    const digit = /^Digit(\d)$/.exec(e.code)?.[1]
    const f =
      mod && e.altKey && digit && '0123'.includes(digit)
        ? () => block((digit === '0' || here.block === `H${digit}` ? 'P' : `H${digit}`) as Tag)
        : mod && e.shiftKey && !e.altKey
          ? ({ h: doing.mark, '8': () => doing.list('UL'), '7': () => doing.list('OL') } as Record<string, () => void>)[digit ?? key]
          : mod && !e.altKey
            ? { b: doing.bold, i: () => edit(() => document.execCommand('italic')) }[key]
            : undefined
    if (f) {
      e.preventDefault()
      return f()
    }
    if (mod) return
    if (e.key === 'Enter' && e.shiftKey) {
      // not in every Safari a line inside the paragraph
      e.preventDefault()
      return document.execCommand('insertLineBreak')
    }
    // Safari has no beforeinput when there is nothing left to delete
    if (/^(?:Backspace|Delete)$/.test(e.key) && deleted(e, e.key === 'Backspace')) return
    if (e.key === 'Tab') {
      const c = cellOf(selectionIn(el)?.startContainer ?? null)
      if (!c && !here.list) return
      e.preventDefault()
      edit((x) => (c ? tabFrom(c, e.shiftKey) : indent(x, e.shiftKey ? -1 : 1)))
    }
  }

  // the listeners stay, what they do is of the last render
  const now = useRef({ id, intent, onKeyDown, lookAround, paste, soon, commit, instead, sample })
  now.current = { id, intent, onKeyDown, lookAround, paste, soon, commit, instead, sample }
  useEffect(() => {
    const el = ref.current!
    // closing the page or opening another text does not wait until the words have been read
    onHandOver(() => timer.current && now.current.commit())
    const off = new AbortController()
    const { signal } = off
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void) => el.addEventListener(name, f, { signal })
    on('beforeinput', (e) => now.current.intent(e))
    on('keydown', (e) => now.current.onKeyDown(e))
    on('input', (e) => {
      // the item after a ticked one is still to be done
      const li = (e as InputEvent).inputType === 'insertParagraph' && linesOf(el)[0]
      if (li && li.dataset.task) li.dataset.task = ' '
      now.current.soon()
    })
    on('compositionstart', () => {
      composing.current = true
      el.dataset.composing = ''
    })
    on('compositionend', () => {
      composing.current = false
      delete el.dataset.composing
      now.current.soon()
    })
    const moved = () => now.current.lookAround()
    const pasted = (e: ClipboardEvent) => {
      if (inField(e.target) || !e.clipboardData || el.closest('[inert]')) return
      e.preventDefault()
      const data = copyOf(e.clipboardData)
      // on the sample, without having gone into it: begin a text of one's own
      if (now.current.sample && !el.contains(e.target as Node)) return void now.current.instead(data)
      void now.current.paste(data)
    }
    // Safari only pastes outside a text box when somebody says that it may
    const may = (e: Event) => !inField(e.target) && e.preventDefault()
    document.addEventListener('selectionchange', moved, { signal })
    document.addEventListener('paste', pasted, { signal })
    document.addEventListener('beforepaste', may, { signal })
    return () => off.abort()
  }, [])

  // the keyboard and the format tray make the page shorter, a heading makes the
  // line taller: keep it in sight, or the picture that is being changed
  const chosen = useRef(pic)
  chosen.current = pic
  useEffect(() => {
    const el = ref.current!
    const box = el.closest('.rich-scroll')!
    let was = box.clientHeight
    const watch = new ResizeObserver(() => {
      if (chosen.current) chosen.current.scrollIntoView({ block: 'nearest' })
      else if (box.clientHeight < was) showCaret(el)
      was = box.clientHeight
    })
    watch.observe(box)
    return () => watch.disconnect()
  }, [])

  // on a phone the tray takes the place of the keyboard, and the caret stays
  useEffect(() => {
    const el = ref.current!
    el.inputMode = phone && tray ? 'none' : ''
    if (phone && tray) showCaret(el)
  }, [phone, tray])

  const picTools = pic && (
    <PictureTools
      key={pic.dataset.lc}
      img={pic}
      floating={!phone}
      onSize={(n) => setData(pic, 'size', n === 100 ? '' : String(n))}
      onCaption={(c) => setData(pic, 'cap', c.trim())}
      onReplace={() => replacing.current?.click()}
      onDelete={() => drop(pic)}
      onClose={() => setPic(null)}
    />
  )
  const pick = (f: (files: File[]) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length) f(files)
  }

  return (
    <div className="writer">
      {!phone && <DeskBar here={state} doing={doing} before={before} after={after} />}
      <input ref={picking} type="file" accept="image/*" multiple hidden onChange={pick((files) => void addPhotos(files))} />
      <input ref={replacing} type="file" accept="image/*" hidden onChange={pick(([f]) => pic && void swap(pic, f))} />
      <input ref={opening} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" multiple hidden onChange={pick((files) => void openTexts(files))} />
      <div className="rich-scroll">
        <div
          ref={ref}
          className={'rich' + (empty ? ' empty' : '') + (titled ? ' first-title' : '')}
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          data-placeholder={t('placeholder')}
          role="textbox"
          aria-multiline="true"
          aria-label={t('write')}
          onMouseDown={(e) => {
            // no caret, and on a phone no keyboard, for a picture or a tick box
            const el = e.target as HTMLElement
            if ((el.matches('img[data-lc]') && !hasMouse()) || boxAt(ref.current!, e.clientX, e.clientY)) e.preventDefault()
          }}
          onClick={(e) => {
            const el = e.target as HTMLElement
            const box = boxAt(ref.current!, e.clientX, e.clientY)
            if (box) change(() => (box.dataset.task = box.dataset.task === 'x' ? ' ' : 'x'))
            setPic(el instanceof HTMLImageElement && el.dataset.lc ? el : null)
          }}
        />
        {empty && (
          <div className="start">
            <button className="btn primary" onClick={() => void pasteButton()}>
              {t('pasteHere')}
            </button>
            <button className="btn" onClick={() => opening.current?.click()}>
              {t('openFile')}
            </button>
            <button className="btn" onClick={() => useDocs.getState().setContent(sampleFor(lang), id)}>
              {t('useSample')}
            </button>
          </div>
        )}
        {!phone && picTools}
        {hover?.top !== undefined && <i className="drop-line" style={{ top: hover.top }} />}
      </div>
      {hover?.hint && <p className="drop-hint">{t(hover.hint)}</p>}
      {sample && !pic && !(phone && tray) && (
        <div className="sample-strip">
          <span>{t('isSample')}</span>
          <button onClick={() => void instead('caret')}>{t('blankPage')}</button>
          <button onClick={() => void pasteButton()}>{t('pasteMine')}</button>
        </div>
      )}
      {phone ? (
        <div className="ptools">{picTools || <PhoneBar here={state} doing={doing} tray={tray} setTray={setTray} after={after} />}</div>
      ) : (
        <div className="editor-foot">
          <span>{t('chars', { n: charCount(content) })}</span>
          <span>{t('editorHint')}</span>
        </div>
      )}
    </div>
  )
}
