import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { domToMd, isMarkdown, mdToHtml, pastedHtml, pastedText } from '../editor/md'
import { cellOf, deleteNear, leaveTable, roomAround, tabFrom } from '../editor/table'
import { autoTitle } from '../engine/render'
import { IMAGE_SIZES } from '../engine/imageref'
import { useLang, useT } from '../i18n'
import { getImageBlob, putImage } from '../store/db'
import { useDocs } from '../store/docs'
import { sampleFor } from '../store/sample'
import { useToast } from './hooks'
import { useScreen } from './screen'
import { presetById } from '../style/presets'
import { Icon } from './icons'
import { surface } from '../editor/place'
import { pickStyle, styleFor } from '../store/choose'
import { charCount } from './count'

// A formatted editor: headings look like headings, bold looks bold, and no
// Markdown marks are ever shown. Every change goes through the browser's own
// editing commands so ⌘Z keeps working; the document is read back as Markdown.

const cmd = (name: string, value?: string) => document.execCommand(name, false, value)

const imageUrls = new Map<string, string>()
async function hydrate(root: HTMLElement) {
  for (const img of Array.from(root.querySelectorAll<HTMLImageElement>('img[data-lc]'))) {
    const id = img.dataset.lc!
    if (!imageUrls.has(id)) {
      const blob = await getImageBlob(id)
      if (!blob) continue
      imageUrls.set(id, URL.createObjectURL(blob))
    }
    if (img.getAttribute('src') !== imageUrls.get(id)) img.src = imageUrls.get(id)!
  }
}

const SOLID = 'img[data-lc],hr[data-break]'
/** After every load and every change: nobody types into a picture, and a table has a line above and below. */
function settle(root: HTMLElement) {
  root.querySelectorAll(SOLID).forEach((el) => el.setAttribute('contenteditable', 'false'))
  showCaptions(root)
  roomAround(root)
}

/** The paragraph around a picture shows its caption, as the page will. */
function showCaptions(root: HTMLElement) {
  for (const p of Array.from(root.querySelectorAll<HTMLElement>('[data-below]'))) if (!p.querySelector('img[data-cap]')) p.removeAttribute('data-below')
  for (const img of Array.from(root.querySelectorAll<HTMLImageElement>('img[data-cap]'))) {
    const p = img.parentElement
    if (p && p !== root && p.dataset.below !== img.dataset.cap) p.dataset.below = img.dataset.cap
  }
}

const BLOCK_SEL = 'p,div:not(.rich),h1,h2,h3,li,pre,th,td'

function blockOf(node: Node | null, root: HTMLElement): HTMLElement | null {
  const el = node instanceof HTMLElement ? node : node?.parentElement
  const b = el?.closest<HTMLElement>(BLOCK_SEL)
  return b && root.contains(b) && b !== root ? b : null
}

function selectionIn(root: HTMLElement) {
  const sel = getSelection()
  if (!sel || !sel.rangeCount) return null
  const r = sel.getRangeAt(0)
  return root.contains(r.commonAncestorContainer) ? r : null
}

/** Scroll the editor, if need be, so that the line being written can be seen. */
function showCaret(root: HTMLElement) {
  const box = root.closest<HTMLElement>('.rich-scroll')
  const r = selectionIn(root)
  if (!box || !r || document.activeElement !== root) return
  let at = r.getBoundingClientRect()
  // an empty line has no box of its own
  if (!at.height) at = (blockOf(r.startContainer, root) ?? root).getBoundingClientRect()
  const view = box.getBoundingClientRect()
  const gap = 14
  if (at.bottom > view.bottom - gap) box.scrollTop += Math.min(at.bottom - view.bottom + gap, at.top - view.top - gap)
}

/** iPhones put the caret before the full stop when the end of a line is
 *  tapped: a picture added there goes after it. */
export function passPunctuation(root: HTMLElement) {
  const r = selectionIn(root)
  const block = r?.collapsed && blockOf(r.startContainer, root)
  if (!r || !block) return
  const rest = document.createRange()
  rest.setStart(r.startContainer, r.startOffset)
  rest.setEnd(block, block.childNodes.length)
  if (!/^[\p{P}\s]+$/u.test(rest.toString())) return
  const sel = getSelection()!
  sel.selectAllChildren(block)
  sel.collapseToEnd()
}

function htmlOf(range: Range) {
  const box = document.createElement('div')
  box.append(range.cloneContents())
  return box.innerHTML
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * A heading buried in running text ("……降临二如果我是一个人类……"): select it
 * and press H2, and it is lifted onto its own line with the text around it
 * kept as paragraphs.
 */
function lift(root: HTMLElement, tag: string): boolean {
  const r = selectionIn(root)
  if (!r || r.collapsed) return false
  const block = blockOf(r.startContainer, root)
  if (!block || block !== blockOf(r.endContainer, root) || !/^(P|DIV)$/.test(block.tagName)) return false
  const head = document.createRange()
  head.setStart(block, 0)
  head.setEnd(r.startContainer, r.startOffset)
  const tail = document.createRange()
  tail.setStart(r.endContainer, r.endOffset)
  tail.setEnd(block, block.childNodes.length)
  if (!head.toString().trim() && !tail.toString().trim()) return false
  const title = r
    .toString()
    .trim()
    .replace(/[，,。：:；;]+$/, '')
    .replace(/^([一二三四五六七八九十]{1,2})(?=[\u4e00-\u9fff])(?![个件次种些点年月天位条只本张场段步层句类])/, '$1、')
  const before = htmlOf(head).replace(/(\s|&nbsp;|<br>)+$/, '')
  const after = htmlOf(tail).replace(/^(\s|&nbsp;|<br>|[，,。：:；;])+/, '')
  const all = document.createRange()
  all.selectNodeContents(block)
  const sel = getSelection()!
  sel.removeAllRanges()
  sel.addRange(all)
  const tagName = tag.toLowerCase()
  const parts = [before && `<p>${before}</p>`, `<${tagName}>${escapeHtml(title)}</${tagName}>`, after && `<p>${after}</p>`]
  cmd('insertHTML', parts.filter(Boolean).join(''))
  // browsers sometimes leave the replaced block empty
  for (const p of Array.from(root.querySelectorAll('p,div:not(.rich)'))) if (!p.textContent && !p.querySelector('img,br')) p.remove()
  return true
}

async function compress(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const max = 2160
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  if (k === 1 && file.size < 1.5e6) return file
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  return new Promise((res) => c.toBlob((b) => res(b ?? file), type, 0.9))
}

type State = { block: string; bold: boolean; mark: boolean }
type Tool = { key: string; label: string; icon?: () => React.ReactNode; text?: string; on?: boolean; run: () => void }

const keep = (e: React.MouseEvent) => e.preventDefault() // keep the caret, and the keyboard, where they are

/** `before` and `after`: what else stands in the bar, at its two ends. */
export function Editor({ before, after }: { before?: React.ReactNode; after?: React.ReactNode }) {
  const t = useT()
  const compact = useScreen() === 'phone'
  const [fmt, setFmt] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const [pic, setPic] = useState<HTMLImageElement | null>(null)
  const docId = useDocs((s) => s.doc?.id)
  const content = useDocs((s) => s.doc?.content ?? '')
  const layout = useDocs((s) => s.doc?.settings.style.detail.layout)
  const setContent = useDocs((s) => s.setContent)
  const flush = useDocs((s) => s.flush)
  const toast = useToast((s) => s.show)
  const shown = useRef<string | null>(null)
  const frame = useRef(0)
  const [state, setState] = useState<State>({ block: 'P', bold: false, mark: false })

  useEffect(() => {
    const el = (surface.current = ref.current)
    return () => {
      if (surface.current === el) surface.current = null
    }
  }, [])

  // Load the document into the editor, but never while the change came from it.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || content === shown.current) return
    el.innerHTML = mdToHtml(content) || '<p><br></p>'
    shown.current = content
    setPic(null)
    settle(el)
    void hydrate(el)
  }, [docId, content])

  const sync = () => {
    clearTimeout(frame.current)
    frame.current = window.setTimeout(() => {
      const el = ref.current
      if (!el) return
      settle(el)
      setPic((p) => (p && !el.contains(p) ? null : p)) // cut or undone
      const md = domToMd(el)
      shown.current = md
      setContent(md)
    }, 30)
  }

  useEffect(() => {
    document.execCommand('defaultParagraphSeparator', false, 'p')
    const onSel = () => {
      const el = ref.current
      const r = el && selectionIn(el)
      if (!r) return
      const node = r.startContainer instanceof HTMLElement ? r.startContainer : r.startContainer.parentElement
      const b = node?.closest('h1,h2,h3,blockquote,ul,ol')
      const block = b && el.contains(b) ? b.tagName : 'P'
      setState({
        block,
        // headings are bold already: B only lights up for bold text in a paragraph
        bold: !/^H\d$/.test(block) && document.queryCommandState('bold'),
        mark: !!node?.closest('mark'),
      })
    }
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  }, [])

  /** Backspace and Delete beside a table (see table.ts); true when that was all. */
  const deleted = (e: { preventDefault: () => void }, back: boolean) => {
    const el = ref.current!
    const r = selectionIn(el)
    if (!r || !deleteNear(r, el, back)) return false
    e.preventDefault()
    sync()
    return true
  }
  // Android names no key in keydown, only here; React has no such event
  useEffect(() => {
    const el = ref.current!
    const before = (e: InputEvent) => {
      // Safari does not take back what cannot be edited
      if (/^history/.test(e.inputType)) el.querySelectorAll(SOLID).forEach((x) => x.removeAttribute('contenteditable'))
      const way = /^delete.*(Backward|Forward)$|^deleteByCut$/.exec(e.inputType)
      if (way) deleted(e, way[1] === 'Backward')
    }
    el.addEventListener('beforeinput', before)
    return () => el.removeEventListener('beforeinput', before)
  }, [])

  // the keyboard and the format tray make the page shorter, a heading makes
  // the line taller: keep it in sight
  useEffect(() => {
    const el = ref.current
    const box = el?.closest('.rich-scroll')
    if (!el || !box) return
    let last = box.clientHeight
    const watch = new ResizeObserver(() => {
      if (box.clientHeight < last) showCaret(el)
      last = box.clientHeight
    })
    watch.observe(box)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (fmt && ref.current) showCaret(ref.current)
  }, [state.block, fmt])

  const run = (f: () => void) => {
    const el = ref.current
    if (!el) return
    if (!selectionIn(el)) el.focus()
    f()
    sync()
  }

  /** The cell the caret is in: it holds lines of text, no headings or lists. */
  const cell = () => cellOf(selectionIn(ref.current!)?.startContainer ?? null)
  const runBlock = (f: () => void) => run(() => cell() || f())
  /** What a cell cannot hold goes under the table. */
  const runBelow = (f: () => void) =>
    run(() => {
      const c = cell()
      if (c) leaveTable(c)
      f()
    })

  const heading = (tag: 'H1' | 'H2' | 'H3') =>
    runBlock(() => {
      if (lift(ref.current!, tag)) return
      cmd('formatBlock', state.block === tag ? 'p' : tag.toLowerCase())
    })

  const quote = () =>
    runBlock(() => {
      if (state.block === 'BLOCKQUOTE') {
        cmd('outdent')
        cmd('formatBlock', 'p') // outdent leaves bare text behind
      } else cmd('formatBlock', 'blockquote')
    })

  const mark = () =>
    run(() => {
      const r = selectionIn(ref.current!)
      if (!r) return
      const node = r.startContainer instanceof HTMLElement ? r.startContainer : r.startContainer.parentElement
      const m = node?.closest('mark')
      if (m) {
        const all = document.createRange()
        all.selectNode(m)
        getSelection()!.removeAllRanges()
        getSelection()!.addRange(all)
        cmd('insertHTML', m.innerHTML)
      } else if (!r.collapsed) {
        cmd('insertHTML', `<mark>${htmlOf(r)}</mark>`)
      }
    })

  /** Store a picture; null, and a word to the user, when it cannot be read. */
  const store = async (f: File) => {
    try {
      return await putImage(await compress(f))
    } catch {
      toast(t('imageBad'))
      return null
    }
  }

  const addImages = async (files: File[]) => {
    const html: string[] = []
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue
      const id = await store(f)
      if (id) html.push(`<p><img data-lc="${id}"></p>`)
    }
    if (!html.length) return
    const root = ref.current!
    if (!selectionIn(root)) {
      // no caret yet: photographs go after what is written, not above the title
      root.focus()
      getSelection()!.selectAllChildren(root)
      getSelection()!.collapseToEnd()
    }
    passPunctuation(root)
    runBelow(() => cmd('insertHTML', html.join('')))
    void hydrate(ref.current!)
  }

  /** A text just arrived on an empty page: say so if another style is made for it. */
  const offerStyle = () =>
    setTimeout(() => {
      const d = useDocs.getState().doc
      const id = d && styleFor(d.content, d.settings.styleId)
      const p = id && presetById(id)
      if (!p) return
      const why = t(({ steps: 'whySteps', rail: 'whyRail', vertical: 'whyVertical', quote: 'whyQuote', book: 'whyBook', talk: 'whyTalk', list: 'whyList', collage: 'whyCollage' } as const)[id])
      toast(t('tryStyle', { why, name: p[useLang.getState().lang] }), { label: t('useIt'), run: () => pickStyle(p.id, p.spec) })
    }, 200)

  /** The caret goes on under a table, not in its last cell. */
  const insert = (html: string) => run(() => cmd('insertHTML', html.replace(/<\/table>$/, '$&<p><br></p>')))

  const paste = async (data: DataTransfer) => {
    const fresh = empty
    const files = Array.from(data.files)
    const text = data.getData('text/plain')
    const inCell = !!cell()
    const from = data.getData('text/html')
    const rich = from && !inCell ? pastedHtml(from, text, fresh) : null
    if (rich) {
      let html = rich.html
      let lost = rich.lost
      for (let i = 0; i < rich.images.length; i++) {
        let id: string | null = null
        try {
          const blob = await (await fetch(rich.images[i])).blob()
          id = await putImage(await compress(new File([blob], 'image', { type: blob.type })))
        } catch {
          lost++
        }
        html = id ? html.replaceAll(`paste-${i}"`, `${id}"`) : html.replace(new RegExp(`<img[^>]*paste-${i}"[^>]*>`, 'g'), '')
      }
      insert(html)
      void hydrate(ref.current!)
      if (lost) toast(t('pasteLost', { n: lost }))
      else if (fresh) offerStyle()
      return
    }
    // Word and Excel add a picture of the text: take it only when there is no text
    if (files.some((f) => f.type.startsWith('image/')) && (!text.trim() || /^\s*https?:\S+\s*$/.test(text))) return addImages(files)
    // one line goes into the line where the caret is; anything longer comes in as it was meant
    const line = text.replace(/^(?:\s*[\r\n])+|[\r\n]\s*$/g, '')
    if (!line.trim()) return
    if (!/[\r\n]/.test(line) && (inCell || !isMarkdown(line))) run(() => cmd('insertText', line))
    else insert(inCell ? line.split(/\s*[\r\n]+\s*/).map(escapeHtml).join('<br>') : mdToHtml(pastedText(text, fresh)))
    if (fresh) offerStyle()
  }

  /** The button on an empty page: read the clipboard, formatting included. */
  const pasteFromButton = async () => {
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
      ref.current?.focus()
      toast(t('pasteByKey'))
      return
    }
    if (!data.getData('text/plain').trim() && !data.getData('text/html').trim() && !data.files.length) return toast(t('clipEmpty'))
    await paste(data)
  }

  const setData = (img: HTMLImageElement, key: 'size' | 'cap', value: string) => {
    if (value) img.dataset[key] = value
    else delete img.dataset[key]
    sync()
  }

  const swap = async (img: HTMLImageElement, f?: File) => {
    const id = f && (await store(f))
    if (!id) return
    const before = img.dataset.lc!
    const use = (x: string) => {
      img.dataset.lc = x
      void hydrate(ref.current!)
      sync()
    }
    use(id)
    toast(t('imgReplaced'), { label: t('undo'), run: () => use(before) })
  }

  const drop = (img: HTMLImageElement) => {
    setPic(null)
    run(() => {
      const r = document.createRange()
      r.selectNode(img)
      const sel = getSelection()!
      sel.removeAllRanges()
      sel.addRange(r)
      cmd('delete')
    })
  }

  // mark the chosen picture, and let go of it with Escape
  useEffect(() => {
    if (!pic) return
    pic.dataset.on = '1'
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setPic(null)
    window.addEventListener('keydown', k)
    return () => {
      delete pic.dataset.on
      window.removeEventListener('keydown', k)
    }
  }, [pic])

  const picTools = pic && (
    <PictureTools
      key={pic.dataset.lc}
      img={pic}
      floating={!compact}
      onSize={(n) => setData(pic, 'size', n === 100 ? '' : String(n))}
      onCaption={(c) => setData(pic, 'cap', c.trim())}
      onReplace={() => replaceRef.current?.click()}
      onDelete={() => drop(pic)}
      onClose={() => setPic(null)}
    />
  )

  const tools: (Tool | null)[] = [
    { key: 'h1', label: t('heading') + ' 1', text: 'H1', on: state.block === 'H1', run: () => heading('H1') },
    { key: 'h2', label: t('heading') + ' 2', text: 'H2', on: state.block === 'H2', run: () => heading('H2') },
    { key: 'h3', label: t('heading') + ' 3', text: 'H3', on: state.block === 'H3', run: () => heading('H3') },
    null,
    { key: 'b', label: t('bold'), icon: Icon.bold, on: state.bold, run: () => run(() => cmd('bold')) },
    { key: 'm', label: t('mark'), icon: Icon.mark, on: state.mark, run: mark },
    null,
    { key: 'q', label: t('quote'), icon: Icon.quote, on: state.block === 'BLOCKQUOTE', run: quote },
    { key: 'l', label: t('list'), icon: Icon.list, on: state.block === 'UL', run: () => runBlock(() => cmd('insertUnorderedList')) },
    null,
    { key: 'hr', label: t('divider'), icon: Icon.divider, run: () => runBelow(() => cmd('insertHorizontalRule')) },
    { key: 'img', label: t('imageInsert'), icon: Icon.image, run: () => fileRef.current?.click() },
    {
      key: 'pb',
      label: t('pageBreak'),
      icon: Icon.pagebreak,
      run: () => runBelow(() => cmd('insertHTML', '<hr data-break="1"><p><br></p>')),
    },
  ]

  const chars = charCount(content)
  const empty = !content.trim()
  // the first short line becomes the title in the picture; show it that way here too
  const firstIsTitle = !empty && autoTitle(content, layout) !== content

  return (
    <div className="writer">
      {!compact && (
        <div className="toolbar" role="toolbar">
          {before}
          {tools.map((tool, i) =>
            tool ? (
              <button
                key={tool.key}
                className="tool"
                title={tool.label}
                aria-label={tool.label}
                aria-pressed={tool.on ?? undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={tool.run}
              >
                {tool.icon ? <tool.icon /> : tool.text}
              </button>
            ) : (
              <span className="tool-sep" key={'s' + i} />
            ),
          )}
          {after}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void addImages(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <input
        ref={replaceRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          if (pic) void swap(pic, e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <div className="rich-scroll">
        <div
          ref={ref}
          className={'rich' + (empty ? ' empty' : '') + (firstIsTitle ? ' first-title' : '')}
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          data-placeholder={t('placeholder')}
          role="textbox"
          aria-multiline="true"
          aria-label={t('write')}
          onInput={sync}
          onClick={(e) => {
            const el = e.target as HTMLElement
            setPic(el instanceof HTMLImageElement && el.dataset.lc ? el : null)
          }}
          onPaste={(e) => {
            e.preventDefault()
            void paste(e.clipboardData)
          }}
          onDrop={(e) => {
            const files = Array.from(e.dataTransfer.files)
            if (files.length) {
              e.preventDefault()
              void addImages(files)
            }
          }}
          onKeyDown={(e) => {
            const mod = e.metaKey || e.ctrlKey
            if (mod && e.key === 's') {
              e.preventDefault()
              void flush().then(() => toast(t('saved')))
              return
            }
            if (mod && e.key === 'b') {
              e.preventDefault()
              run(() => cmd('bold'))
              return
            }
            if (mod && e.key === 'i') {
              e.preventDefault()
              run(() => cmd('italic'))
              return
            }
            // Safari has no beforeinput when there is nothing left to delete
            if (/^(?:Backspace|Delete)$/.test(e.key) && !e.nativeEvent.isComposing && deleted(e, e.key === 'Backspace')) return
            const c = e.key === 'Tab' && cell()
            if (c) {
              e.preventDefault()
              run(() => tabFrom(c, e.shiftKey))
              return
            }
            // Markdown habits still work: "## " at the start of a line makes a heading
            if (e.key === ' ' && !e.nativeEvent.isComposing) {
              const el = ref.current!
              const r = selectionIn(el)
              const block = r && r.collapsed ? blockOf(r.startContainer, el) : null
              if (!r || !block || !/^(?:P|DIV)$/.test(block.tagName)) return
              const head = document.createRange()
              head.setStart(block, 0)
              head.setEnd(r.startContainer, r.startOffset)
              const typed = head.toString()
              const action =
                typed === '#' || typed === '##' || typed === '###'
                  ? () => cmd('formatBlock', 'h' + typed.length)
                  : typed === '>' || typed === '》'
                    ? () => cmd('formatBlock', 'blockquote')
                    : typed === '-' || typed === '*'
                      ? () => cmd('insertUnorderedList')
                      : /^\d{1,2}[.．]$/.test(typed)
                        ? () => {
                            cmd('insertOrderedList')
                            const list = blockOf(selectionIn(el)?.startContainer ?? null, el)?.closest('ol')
                            if (list?.children.length === 1) list.start = parseInt(typed)
                          }
                        : null
              if (!action) return
              e.preventDefault()
              getSelection()!.removeAllRanges()
              getSelection()!.addRange(head)
              cmd('delete')
              action()
              sync()
            }
          }}
        />
        {empty && (
          <div className="start">
            <button className="btn primary" onClick={() => void pasteFromButton()}>
              {t('pasteHere')}
            </button>
            <button className="btn" onClick={() => setContent(sampleFor(useLang.getState().lang))}>
              {t('useSample')}
            </button>
          </div>
        )}
        {!compact && picTools}
      </div>
      {compact ? (
        <div className="ptools">
          {picTools || <div className={'pcard' + (fmt ? ' open' : '')}>
          {fmt && (
            <div className="fmt-tray" role="toolbar" aria-label={t('format2')}>
              <div className="seg fmt-blocks">
                {(
                  [
                    ['P', t('body')],
                    ['H1', t('h1')],
                    ['H2', t('h2')],
                    ['H3', t('h3')],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    aria-pressed={state.block === k}
                    onMouseDown={keep}
                    onClick={() => {
                      if (state.block === k) return
                      if (k === 'P') runBlock(() => cmd('formatBlock', 'p'))
                      else heading(k)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="fmt-marks">
                {tools
                  .filter((x): x is Tool => !!x && ['b', 'm', 'q', 'hr'].includes(x.key))
                  .map((x) => (
                    <button key={x.key} className="tool" aria-label={x.label} aria-pressed={x.on ?? undefined} onMouseDown={keep} onClick={x.run}>
                      {x.icon ? <x.icon /> : x.text}
                      <span>{x.label}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
          <div className="pbar" role="toolbar">
            <button className="tool aa" aria-label={t('format2')} aria-pressed={fmt} onMouseDown={keep} onClick={() => setFmt(!fmt)}>
              Aa
            </button>
            {tools
              .filter((x): x is Tool => !!x && ['l', 'img', 'pb'].includes(x.key))
              .map((x) => (
                <button key={x.key} className="tool" aria-label={x.label} title={x.label} aria-pressed={x.on ?? undefined} onMouseDown={keep} onClick={x.run}>
                  {x.icon && <x.icon />}
                </button>
              ))}
            {after}
          </div>
          </div>}
        </div>
      ) : (
        <div className="editor-foot">
          <span>{t('chars', { n: chars })}</span>
          <span>{t('editorHint')}</span>
        </div>
      )}
    </div>
  )
}

/** What can be done with one picture. Under it on wide screens; in place of the bar on phones. */
function PictureTools({
  img,
  floating,
  onSize,
  onCaption,
  onReplace,
  onDelete,
  onClose,
}: {
  img: HTMLImageElement
  floating: boolean
  onSize: (n: number) => void
  onCaption: (c: string) => void
  onReplace: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const t = useT()
  const [size, setSize] = useState(Number(img.dataset.size) || 100)
  const [cap, setCap] = useState(img.dataset.cap ?? '')
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    if (!floating) return
    const box = img.closest<HTMLElement>('.rich-scroll')!
    const place = () => setTop(img.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop + 8)
    place()
    const ro = new ResizeObserver(place)
    ro.observe(img)
    ro.observe(box)
    return () => ro.disconnect()
  }, [img, floating])
  const labels = [t('imgSmall'), t('imgMedium'), t('imgLarge')]
  return (
    <div className={'pic-tools' + (floating ? ' floating' : ' pcard open')} style={floating ? { top } : undefined} role="toolbar" aria-label={t('imgTools')}>
      <input className="input" value={cap} maxLength={60} placeholder={t('imgCaption')} aria-label={t('imgCaption')} onChange={(e) => (setCap(e.target.value), onCaption(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && onClose()} />
      <div className="pic-row">
        <div className="seg">
          {IMAGE_SIZES.map((n, i) => (
            <button key={n} aria-pressed={size === n} onMouseDown={keep} onClick={() => (setSize(n), onSize(n))}>
              {labels[i]}
            </button>
          ))}
        </div>
        <button className="btn ghost sm" onMouseDown={keep} onClick={onReplace}>
          <Icon.image /> {t('imgReplace')}
        </button>
        <button className="btn ghost icon sm" aria-label={t('delete')} title={t('delete')} onMouseDown={keep} onClick={onDelete}>
          <Icon.trash />
        </button>
        {!floating && (
          <button className="btn sm" onClick={onClose}>
            {t('imgDone')}
          </button>
        )}
      </div>
    </div>
  )
}
