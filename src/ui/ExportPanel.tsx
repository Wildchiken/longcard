import { useEffect, useState } from 'react'
import { canShareFiles, canWriteWebp, downloadFile, mustHold, shareFiles, type ExportFormat } from '../engine/share'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useToast } from './hooks'
import { Icon } from './icons'
import { Panel } from './Panel'
import { PageCanvas } from './Preview'
import { useExport, type Note } from './useExport'

const FORMATS: ExportFormat[] = ['png', 'jpeg', 'webp', 'pdf']
const SCALES = [1, 2, 3]

export function ExportPanel({ comp, title, onClose }: { comp: Composition; title: string; onClose: () => void }) {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const settings = useDocs((s) => s.doc!.settings)
  const setSettings = useDocs((s) => s.setSettings)
  const toast = useToast((s) => s.show)
  const [webp] = useState(canWriteWebp)
  const [held] = useState(() => mustHold())
  const [format, setFormat] = useState<ExportFormat>(() => {
    const was = localStorage.getItem('lc.format') as ExportFormat | null
    return !was || (was === 'webp' && !webp) ? 'png' : was
  })
  const [scale, setScale] = useState(() => Math.min(held ? 2 : 3, Number(localStorage.getItem('lc.scale')) || 2))
  const { files, state, progress, parts, notes, hold, retry } = useExport(comp, doc.title, format, scale)
  useEffect(() => {
    localStorage.setItem('lc.format', format)
    localStorage.setItem('lc.scale', String(scale))
  }, [format, scale])
  const say = (n: Note) => {
    if (n.kind === 'parts') return t('inParts', { n: n.n })
    if (n.kind === 'scale') return t(notes[0] === n ? 'imageTooBig' : 'shrunk', { s: +n.scale.toFixed(1) })
    return t('fontsMissing')
  }

  const first = comp.pages[0]
  const real = notes.find((n) => n.kind === 'scale')?.scale ?? scale
  const w = Math.round(first.width * real)
  const h = Math.round(first.height * real)

  const share = async () => {
    if (!files) return
    try {
      await shareFiles(files, doc.title)
    } catch {
      toast(t('tryAgain'))
    }
  }

  const download = async () => {
    if (!files) return
    if (files.length > 1) downloadFile(await (await import('../engine/export')).zipFiles(files, doc.title))
    else downloadFile(files[0])
  }

  const cards = comp.settings.mode === 'cards'
  // known before the files are ready, so the buttons do not move under a waiting thumb
  const type = format === 'pdf' ? 'application/pdf' : `image/${format}`
  const canShare = canShareFiles(files ?? [new File(['-'], `a.${format}`, { type })])
  const canCopy = format === 'png' && (files ?? comp.pages).length === 1 && typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

  const copy = async () => {
    if (!files) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': files[0] })])
      toast(t('copied'))
    } catch {
      toast(t('tryAgain'))
    }
  }

  const sizeMB = files ? (files.reduce((a, f) => a + f.size, 0) / 1024 / 1024).toFixed(1) : ''
  const busy = state === 'working'
  const many = parts ? parts > 1 : format !== 'pdf' && comp.pages.length > 1
  const shown = cards ? comp.pages.slice(0, 3) : comp.pages.slice(0, 1)
  const more = comp.pages.length - shown.length

  return (
    <Panel
      title={title}
      onClose={onClose}
      className="save-sheet"
      footer={
        <div className="save-actions">
          {notes.length > 0 && <p className="hint">{notes.map(say).join(' · ')}</p>}
          {hold ? (
            <p style={{ margin: '8px 0', textAlign: 'center' }}>{t('holdToSave')}</p>
          ) : (
            <button className="btn primary save-go" disabled={busy} onClick={state === 'failed' ? retry : canShare ? share : download}>
              {busy ? (
                <>
                  {t('exporting')} {progress > 0 ? `${Math.round(progress * 100)}%` : ''}
                </>
              ) : state === 'failed' ? (
                t('tryAgain')
              ) : canShare ? (
                <>
                  <Icon.share /> {t('share')}
                </>
              ) : (
                <>
                  <Icon.download /> {many ? t('zip') : t('download')} · {sizeMB} MB
                </>
              )}
            </button>
          )}
          {canShare && !held && (
            <button className="btn ghost" disabled={!files} onClick={download}>
              <Icon.download /> {many ? t('zip') : t('download')}
              {files && ` · ${sizeMB} MB`}
            </button>
          )}
          {!canShare && canCopy && !held && (
            <button className="btn ghost" disabled={!files} onClick={copy}>
              <Icon.copy /> {t('copyImage')}
            </button>
          )}
        </div>
      }
    >
      <div className={'export-preview' + (cards || (hold && hold.length > 1) ? ' is-cards' : '')}>
        {hold
          ? // the pictures themselves; of a long one only the top shows, but all of it is saved
            hold.map((src, i) => (
              <div className="ep" key={i}>
                <img src={src} alt="" style={{ display: 'block', width: '100%', ...(!cards && { aspectRatio: '3 / 4', objectFit: 'cover', objectPosition: 'top' }) }} />
              </div>
            ))
          : shown.map((p, i) => (
              <div className="ep" key={p.index}>
                <PageCanvas comp={comp} page={p} y1={cards ? p.height : Math.min(p.height, p.width * 1.25)} width={cards ? 120 : 220} eager />
                {more > 0 && i === shown.length - 1 && <span className="ep-more">+{more}</span>}
              </div>
            ))}
      </div>
      <div className="field sign">
        <div className="sign-head">
          <label className="label" htmlFor="sig">
            {t('signature')}
          </label>
          <input
            className="switch"
            type="checkbox"
            role="switch"
            aria-label={t('showSignature')}
            checked={settings.showSignature}
            onChange={(e) => setSettings({ showSignature: e.target.checked })}
          />
        </div>
        <input
          className="input"
          id="sig"
          value={settings.signature}
          placeholder={t('signaturePh')}
          disabled={!settings.showSignature}
          onChange={(e) => setSettings({ signature: e.target.value })}
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="wm">
          {t('watermark')}
        </label>
        <input className="input" id="wm" value={settings.watermark} placeholder={t('watermarkPh')} onChange={(e) => setSettings({ watermark: e.target.value })} />
      </div>
      {!held && (
        <div className="field">
          <span className="label">{t('format')}</span>
          <div className="chips">
            {FORMATS.filter((f) => webp || f !== 'webp').map((f) => (
              <button key={f} className="chip" aria-pressed={format === f} onClick={() => setFormat(f)}>
                {f.toUpperCase()}
              </button>
            ))}
          </div>
          {format === 'pdf' && <p className="hint">{t('pdfHint')}</p>}
        </div>
      )}
      <div className="field">
        <span className="label">{t('resolution')}</span>
        <div className="chips">
          {SCALES.filter((s) => s < 3 || !held).map((s) => (
            <button key={s} className="chip" aria-pressed={scale === s} onClick={() => setScale(s)}>
              {s}×
            </button>
          ))}
        </div>
        <p className="hint">
          {/* the parts of a page that was cut are not all of one height */}
          {t(notes.some((n) => n.kind === 'parts') ? 'widthHint' : 'sizeHint', { w, h })}
          {comp.pages.length > 1 ? ` · ${t('pages', { n: comp.pages.length })}` : ''}
        </p>
        {/* only photographs make a PNG larger than a JPEG; warn from the pixel count until the real size is known */}
        {format === 'png' && !held && comp.blocks.some((b) => b.type === 'image') && w * h * comp.pages.length > 14_000_000 && (!files || Number(sizeMB) > 8) && <p className="hint">{t('pngLarge')}</p>}
      </div>
    </Panel>
  )
}
