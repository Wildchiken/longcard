import { useMemo, useState, type ComponentType } from 'react'
import type { Composition } from '../engine/render'
import { canShareFiles, canWriteWebp, downloadFile, fromHomeScreen, mustHold, shareFiles, type ExportFormat } from '../engine/share'
import { PAGE_WIDTH } from '../engine/types'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { local } from '../store/local'
import { useToast } from './hooks'
import { Icon } from './icons'
import { Choices, Row } from './parts'
import { Signature, Watermark } from './Byline'
import { PageCanvas } from './Preview'
import { hasMouse, useScreen } from './screen'
import { closeSheet } from './steps'
import type { ShellProps } from './Tools'
import { BookSave } from './BookSave'
import { useExport } from './useExport'
import { useView } from './view'

const FORMATS: ExportFormat[] = ['png', 'jpeg', 'webp', 'pdf']
const SCALES = [1, 2, 3]

export function useSaveLabel(comp: Composition | null) {
  const t = useT()
  const mode = useDocs(s => s.doc!.settings.mode)
  if (mode === 'book') return t('bookSave')
  return comp?.settings.mode === 'cards' ? t('saveCards', { n: comp.pages.length }) : t('saveLong')
}

const megabytes = (files: File[]) => (files.reduce((a, f) => a + f.size, 0) / 1024 / 1024).toFixed(1)

/** The last step: a name on it, the kind of file, and out it goes. */
export type SaveProps = { comp: Composition; shell: ComponentType<ShellProps>; leaving: boolean }
export function Save(props: SaveProps) {
  return props.comp.settings.mode === 'book' ? <BookSave {...props} /> : <PictureSave {...props} />
}
const cardTitle = (title: string, index: number) => (title || 'longcard') + '-' + String(index + 1).padStart(2, '0')

function PictureSave({ comp: source, shell: Shell, leaving }: SaveProps) {
  const t = useT()
  const name = useDocs((s) => s.doc!.title)
  const toast = useToast((s) => s.show)
  const small = useScreen() === 'phone'
  const cards = source.settings.mode === 'cards'
  const range = small && cards && source.pages.length > 1
  const at = Math.min(useView(s => s.cardIndex), source.pages.length - 1)
  const [scope, setScope] = useState<'all' | 'one'>('all')
  const one = range && scope === 'one'
  const comp = useMemo(() => one ? { ...source, pages: [source.pages[at]] } : source, [source, one, at])
  const title = one ? cardTitle(name, at) : name
  const [webp] = useState(canWriteWebp)
  const [format, setFormat] = useState<ExportFormat>(() => {
    const was = local.get('lc.format') as ExportFormat | null
    return !was || (was === 'webp' && !webp) ? 'png' : was
  })
  const [scale, setScale] = useState(() => Number(local.get('lc.scale')) || 2)
  const out = useExport(comp, title, format, scale)
  const [done, setDone] = useState(false)

  const page = comp.pages[0]
  const thumb = Math.min(74, Math.floor(105 * page.width / page.height))
  const { files, state } = out
  // known before the files are ready, so that no button moves under a waiting thumb
  const n = files?.length ?? out.parts ?? (format === 'pdf' ? 1 : comp.pages.length)
  const canShare = canShareFiles(files ?? [new File(['-'], `a.${format}`, { type: format === 'pdf' ? 'application/pdf' : `image/${format}` })])
  const canCopy = format === 'png' && n === 1 && typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
  const size = files ? ` · ${megabytes(files)} MB` : ''
  const busy = state !== 'ready'

  const said = format === 'pdf' ? t('outPdf') : cards ? t('outCards', { n: comp.pages.length }) : t('outLong')
  const oops = () => toast(t('failed'))

  const share = async () => {
    try {
      if (!(await shareFiles(files!, title))) return // closed again: nothing happened
      setDone(true)
      setTimeout(() => {
        setDone(false)
        closeSheet()
        toast(said)
      }, 900)
    } catch {
      oops()
    }
  }
  const download = async (each: boolean) => {
    if (files!.length > 1 && !each) downloadFile(await (await import('../engine/export')).zipFiles(files!, title))
    else
      for (const [i, f] of files!.entries()) {
        if (i) await new Promise((r) => setTimeout(r, 400))
        downloadFile(f)
      }
    toast(said)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': files![0] })])
      toast(t('copied'))
    } catch {
      oops()
    }
  }

  // With a mouse, a file is what people want; with a finger, the photo library.
  const mouse = hasMouse()
  const shareFirst = canShare && !mouse
  const zip = n > 1 && (mouse || canShare)
  const downloadLabel = (zip ? t('zip', { n }) : n > 1 ? t('downloadEach', { n }) : t('download')) + size

  const waiting = (
    <>
      <i className="fill" style={{ scale: `${out.progress} 1` }} />
      <span>{t('exporting')}</span>
    </>
  )
  const foot = out.hold ? undefined : state === 'failed' ? (
    <button className="btn primary save-go" onClick={out.retry}>
      {t('tryAgain')}
    </button>
  ) : (
    <>
      <button className={'btn primary save-go' + (done ? ' done' : '')} disabled={busy || done} aria-busy={busy} onClick={shareFirst ? share : () => void download(!zip)}>
        {busy ? (
          waiting
        ) : done ? (
          <>
            <Icon.check /> {t('outDone')}
          </>
        ) : shareFirst ? (
          <>
            <Icon.share /> {format === 'pdf' ? t('sharePdf') : t('share')}
          </>
        ) : (
          <>
            <Icon.download /> {downloadLabel}
          </>
        )}
      </button>
      {shareFirst
        ? !fromHomeScreen() && (
            <button className="btn ghost" disabled={busy} onClick={() => void download(false)}>
              {(n > 1 ? t('saveZip') : t('saveFile')) + size}
            </button>
          )
        : (canCopy || canShare) && (
            <div className="save-more">
              {canCopy && (
                <button className="btn" disabled={busy} onClick={() => void copy()}>
                  <Icon.copy /> {t('copyImage')}
                </button>
              )}
              {canShare && (
                <button className="btn" disabled={busy} onClick={() => void share()}>
                  <Icon.share /> {t('shareTo')}
                </button>
              )}
            </div>
          )}
    </>
  )

  const real = out.notes.find((x) => x.kind === 'scale')?.scale ?? scale
  const pixels = { w: Math.round(page.width * real), h: Math.round(page.height * real) }
  const hint = [
    // the parts of a page that was cut are not all of one height
    t(out.notes.some((x) => x.kind === 'parts') ? 'widthHint' : cards ? 'sizeCards' : 'sizeHint', pixels),
    ...out.notes.map((x) => (x.kind === 'scale' ? t('noteScale') : x.kind === 'parts' ? t('noteParts', { n: x.n }) : t('fontsMissing'))),
    // only photographs make a PNG larger than a JPEG
    ...(format === 'png' && files?.some((f) => f.size > 8 * 1024 * 1024) && comp.blocks.some((b) => b.type === 'image') ? [t('pngLarge')] : []),
    ...(format === 'pdf' && cards ? [t('pdfHint')] : []),
  ]

  return (
    <Shell name="save" title={useSaveLabel(comp)} onClose={closeSheet} foot={foot} leaving={leaving}>
      {out.hold && (
        <div className="hold">
          <p>{t('holdToSave')}</p>
          {out.hold.map((src, i) => (
            <img key={i} src={src} alt="" />
          ))}
        </div>
      )}
      {range && (
        <Choices
          className="seg save-range"
          label={t('saveRange')}
          value={scope}
          onPick={setScope}
          options={[
            { id: 'all', name: t('saveAllCards', { n: source.pages.length }) },
            { id: 'one', name: t('saveOnlyCard', { n: at + 1 }) },
          ]}
        />
      )}
      <div className="save-top">
        {small && (
          <div className="save-look">
            {/* a second card shows behind the first */}
            {cards && comp.pages[1] && <PageCanvas comp={comp} page={comp.pages[1]} width={thumb} eager />}
            <PageCanvas comp={comp} page={page} y1={cards ? page.height : Math.min(page.height, page.width * 1.34)} width={cards ? thumb : 86} eager />
          </div>
        )}
        <Signature />
      </div>
      <Watermark />
      {!mustHold() && (
        <>
          <Row label={t('format')}>
            <Choices
              label={t('format')}
              value={format}
              options={FORMATS.filter((f) => webp || f !== 'webp').map((f) => ({ id: f, name: f.toUpperCase() }))}
              onPick={(f) => {
                local.set('lc.format', f)
                setFormat(f)
              }}
            />
          </Row>
          <Row label={t('resolution')}>
            <Choices
              label={t('resolution')}
              value={String(scale)}
              options={SCALES.map((k) => ({ id: String(k), name: String(PAGE_WIDTH * k) }))}
              onPick={(k) => {
                local.set('lc.scale', k)
                setScale(Number(k))
              }}
            />
          </Row>
        </>
      )}
      <p className="hint">{state === 'failed' ? t('exportFailed') : hint.join(' · ')}</p>
    </Shell>
  )
}

/** On a card, for the mouse: take just this one. */
export function CardTools({ comp, index }: { comp: Composition; index: number }) {
  const t = useT()
  const title = useDocs((s) => s.doc!.title)
  const toast = useToast((s) => s.show)
  const make = async () => {
    const { exportComposition, planExport } = await import('../engine/export')
    const card = { ...comp, pages: [comp.pages[index]] }
    const plan = planExport(card, 'png', Number(local.get('lc.scale')) || 2)
    const { files } = await exportComposition(card, { format: 'png', plan, title: cardTitle(title, index) })
    return files[0]
  }
  const oops = () => toast(t('failed'))
  return (
    <div className="card-tools">
      {typeof ClipboardItem !== 'undefined' && (
        <button
          className="btn icon sm"
          aria-label={t('copyCard', { n: index + 1 })}
          title={t('copyImage')}
          onClick={() => {
            // Safari wants the clipboard to be asked in the click itself
            navigator.clipboard
              .write([new ClipboardItem({ 'image/png': make() })])
              .then(() => toast(t('copied')))
              .catch(oops)
          }}
        >
          <Icon.copy />
        </button>
      )}
      <button className="btn icon sm" aria-label={t('downloadCard', { n: index + 1 })} title={t('download')} onClick={() => void make().then(downloadFile).catch(oops)}>
        <Icon.download />
      </button>
    </div>
  )
}
