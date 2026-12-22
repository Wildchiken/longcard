import { useEffect, useState } from 'react'
import { canShareFiles, canWriteWebp, downloadFile, MAX_CANVAS_AREA, shareFiles, type ExportFormat } from '../engine/share'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useToast } from './hooks'
import { Icon } from './icons'
import { Panel } from './Panel'
import { PageCanvas } from './Preview'

const FORMATS: ExportFormat[] = ['png', 'jpeg', 'webp', 'pdf']
const SCALES = [1, 2, 3]

export function ExportPanel({ comp, title, onClose }: { comp: Composition; title: string; onClose: () => void }) {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const settings = useDocs((s) => s.doc!.settings)
  const setSettings = useDocs((s) => s.setSettings)
  const toast = useToast((s) => s.show)
  const [webp] = useState(canWriteWebp)
  const [format, setFormat] = useState<ExportFormat>(() => {
    const was = localStorage.getItem('lc.format') as ExportFormat | null
    return !was || (was === 'webp' && !webp) ? 'png' : was
  })
  const [scale, setScale] = useState(() => Number(localStorage.getItem('lc.scale')) || 2)
  const [progress, setProgress] = useState<number | null>(null)
  const [files, setFiles] = useState<File[] | null>(null)

  const first = comp.pages[0]
  const w = Math.round(first.width * scale)
  const h = Math.round(first.height * scale)
  const tooBig = format !== 'png' && format !== 'pdf' && w * h > MAX_CANVAS_AREA

  // Make the files as soon as the sheet opens, and again when a choice
  // changes, so saving is one tap. (Sharing needs the tap itself: it cannot
  // wait for the files to be made after it.)
  useEffect(() => {
    let live = true
    setFiles(null)
    const timer = setTimeout(async () => {
      localStorage.setItem('lc.format', format)
      localStorage.setItem('lc.scale', String(scale))
      setProgress(0)
      try {
        const { exportComposition } = await import('../engine/export')
        const r = await exportComposition(comp, { format, scale, title: doc.title }, (p) => live && setProgress(p))
        if (!live) return
        if (r.scale < scale) toast(t('imageTooBig', { s: r.scale.toFixed(1) }))
        else if (r.fallback) toast(t('fontsMissing'))
        setFiles(r.files)
      } catch (e) {
        if (live) toast(t('failed', { msg: (e as Error).message }))
      } finally {
        if (live) setProgress(null)
      }
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [comp, format, scale]) // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    if (!files) return
    try {
      await shareFiles(files, doc.title)
    } catch (e) {
      toast(t('failed', { msg: (e as Error).message }))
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
    } catch (e) {
      toast(t('failed', { msg: (e as Error).message }))
    }
  }

  const sizeMB = files ? (files.reduce((a, f) => a + f.size, 0) / 1024 / 1024).toFixed(1) : ''
  const busy = !files
  const shown = cards ? comp.pages.slice(0, 3) : comp.pages.slice(0, 1)
  const more = comp.pages.length - shown.length

  return (
    <Panel
      title={title}
      onClose={onClose}
      className="save-sheet"
      footer={
        <div className="save-actions">
          <button className="btn primary save-go" disabled={busy} onClick={canShare ? share : download}>
            {busy ? (
              <>
                {t('exporting')} {progress !== null ? `${Math.round(progress * 100)}%` : ''}
              </>
            ) : canShare ? (
              <>
                <Icon.share /> {t('share')}
              </>
            ) : (
              <>
                <Icon.download /> {files!.length > 1 ? t('zip') : t('download')} · {sizeMB} MB
              </>
            )}
          </button>
          {canShare && (
            <button className="btn ghost" disabled={busy} onClick={download}>
              <Icon.download /> {(files ?? comp.pages).length > 1 && format !== 'pdf' ? t('zip') : t('download')}
              {files && ` · ${sizeMB} MB`}
            </button>
          )}
          {!canShare && canCopy && (
            <button className="btn ghost" disabled={busy} onClick={copy}>
              <Icon.copy /> {t('copyImage')}
            </button>
          )}
        </div>
      }
    >
      <div className={'export-preview' + (cards ? ' is-cards' : '')}>
        {shown.map((p, i) => (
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
      <div className="field">
        <span className="label">{t('format')}</span>
        <div className="chips">
          {FORMATS.filter((f) => webp || f !== 'webp').map((f) => (
            <button key={f} className="chip" aria-pressed={format === f} onClick={() => (setFormat(f), setFiles(null))}>
              {f.toUpperCase()}
            </button>
          ))}
        </div>
        {format === 'pdf' && <p className="hint">{t('pdfHint')}</p>}
      </div>
      <div className="field">
        <span className="label">{t('resolution')}</span>
        <div className="chips">
          {SCALES.map((s) => (
            <button key={s} className="chip" aria-pressed={scale === s} onClick={() => (setScale(s), setFiles(null))}>
              {s}×
            </button>
          ))}
        </div>
        <p className="hint">
          {t('sizeHint', { w, h })}
          {comp.pages.length > 1 ? ` · ${t('pages', { n: comp.pages.length })}` : ''}
          {tooBig ? ` · ${t('imageTooBig', { s: Math.sqrt(MAX_CANVAS_AREA / (first.width * first.height)).toFixed(1) })}` : ''}
        </p>
        {/* warn from the pixel count only until the real size is known */}
        {format === 'png' && w * h * comp.pages.length > 14_000_000 && (!files || Number(sizeMB) > 8) && <p className="hint">{t('pngLarge')}</p>}
      </div>
    </Panel>
  )
}
