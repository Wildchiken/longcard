import { useRef } from 'react'
import { useT } from '../i18n'
import { putImage } from '../store/db'
import { useDocs } from '../store/docs'
import { Icon } from './icons'
import { useToast } from './hooks'

/** Replace the selection keeping the browser's undo history when possible. */
function insert(el: HTMLTextAreaElement, text: string, selectFrom?: number, selectTo?: number) {
  el.focus()
  const start = el.selectionStart
  const ok = document.execCommand?.('insertText', false, text)
  if (!ok) {
    el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  if (selectFrom !== undefined) el.setSelectionRange(start + selectFrom, start + (selectTo ?? selectFrom))
}

function wrap(el: HTMLTextAreaElement, mark: string) {
  const { selectionStart: s, selectionEnd: e, value } = el
  const sel = value.slice(s, e)
  if (sel.startsWith(mark) && sel.endsWith(mark) && sel.length >= mark.length * 2) {
    insert(el, sel.slice(mark.length, sel.length - mark.length))
    return
  }
  insert(el, mark + sel + mark, mark.length, mark.length + sel.length)
}

function prefixLines(el: HTMLTextAreaElement, prefix: string) {
  const { value } = el
  const s = value.lastIndexOf('\n', el.selectionStart - 1) + 1
  let e = value.indexOf('\n', el.selectionEnd)
  if (e === -1) e = value.length
  el.setSelectionRange(s, e)
  const lines = value.slice(s, e).split('\n')
  const all = lines.every((l) => l.startsWith(prefix))
  const out = lines.map((l) => (all ? l.slice(prefix.length) : prefix + l.replace(/^(#{1,6} |> |- \[[ x]\] |- )/, ''))).join('\n')
  insert(el, out)
}

function block(el: HTMLTextAreaElement, text: string) {
  const { value, selectionStart: s } = el
  const before = value.slice(0, s)
  const lead = before.length === 0 || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  insert(el, `${lead}${text}\n\n`)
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

export function Editor() {
  const t = useT()
  const ref = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const content = useDocs((s) => s.doc?.content ?? '')
  const setContent = useDocs((s) => s.setContent)
  const snapshot = useDocs((s) => s.snapshot)
  const toast = useToast((s) => s.show)

  const addImages = async (files: File[]) => {
    const el = ref.current
    if (!el) return
    const parts: string[] = []
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue
      const id = await putImage(await compress(f))
      parts.push(`![](lc:${id})`)
    }
    if (parts.length) block(el, parts.join('\n\n'))
  }

  const tools: ({ key: string; label: string; icon?: () => React.ReactNode; text?: string; run: (el: HTMLTextAreaElement) => void } | null)[] = [
    { key: 'h1', label: t('heading') + ' 1', text: 'H1', run: (el) => prefixLines(el, '# ') },
    { key: 'h2', label: t('heading') + ' 2', text: 'H2', run: (el) => prefixLines(el, '## ') },
    null,
    { key: 'b', label: t('bold'), icon: Icon.bold, run: (el) => wrap(el, '**') },
    { key: 'i', label: t('italic'), icon: Icon.italic, run: (el) => wrap(el, '*') },
    { key: 'm', label: t('mark'), icon: Icon.mark, run: (el) => wrap(el, '==') },
    null,
    { key: 'q', label: t('quote'), icon: Icon.quote, run: (el) => prefixLines(el, '> ') },
    { key: 'l', label: t('list'), icon: Icon.list, run: (el) => prefixLines(el, '- ') },
    { key: 't', label: t('todo'), icon: Icon.todo, run: (el) => prefixLines(el, '- [ ] ') },
    null,
    { key: 'hr', label: t('divider'), icon: Icon.divider, run: (el) => block(el, '---') },
    { key: 'pb', label: t('pageBreak'), icon: Icon.pagebreak, run: (el) => block(el, '+++') },
    { key: 'img', label: t('imageInsert'), icon: Icon.image, run: () => fileRef.current?.click() },
  ]

  const chars = content.replace(/\s/g, '').length

  return (
    <>
      <div className="toolbar" role="toolbar">
        {tools.map((tool, i) =>
          tool ? (
            <button
              key={tool.key}
              className="tool"
              title={tool.label}
              aria-label={tool.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ref.current && tool.run(ref.current)}
            >
              {tool.icon ? <tool.icon /> : tool.text}
            </button>
          ) : (
            <span className="tool-sep" key={'s' + i} />
          ),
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
      </div>
      <textarea
        ref={ref}
        className="editor"
        value={content}
        placeholder={t('placeholder')}
        spellCheck={false}
        onChange={(e) => setContent(e.target.value)}
        onPaste={(e) => {
          const files = Array.from(e.clipboardData.files)
          if (files.some((f) => f.type.startsWith('image/'))) {
            e.preventDefault()
            void addImages(files)
          }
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
          const el = e.currentTarget
          if (mod && e.key === 'b') {
            e.preventDefault()
            wrap(el, '**')
          } else if (mod && e.key === 'i') {
            e.preventDefault()
            wrap(el, '*')
          } else if (mod && e.key === 's') {
            e.preventDefault()
            void snapshot('manual').then(() => toast(t('versionSaved')))
          } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            // continue lists and quotes on the next line
            const { value, selectionStart: s } = el
            const lineStart = value.lastIndexOf('\n', s - 1) + 1
            const line = value.slice(lineStart, s)
            const m = /^(\s*)(> |- \[[ x]\] |- |\* |(\d+)\. )/.exec(line)
            if (!m) return
            e.preventDefault()
            if (line.trim() === m[2].trim()) {
              el.setSelectionRange(lineStart, s)
              insert(el, '')
              return
            }
            const next = m[3] ? `${Number(m[3]) + 1}. ` : m[2].replace('[x]', '[ ]')
            insert(el, '\n' + m[1] + next)
          }
        }}
      />
      <div className="editor-foot">
        <span>{t('chars', { n: chars })}</span>
        <span>Markdown · ⌘B ⌘I ⌘S</span>
      </div>
    </>
  )
}
