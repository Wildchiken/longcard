import { useState } from 'react'
import { canShareFiles, downloadFile, MAX_CANVAS_AREA, shareFiles, type ExportFormat } from '../engine/share'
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
  const toast = useToast((s) => s.show)
  const [format, setFormat] = useState<ExportFormat>(() => (localStorage.getItem('lc.format') as ExportFormat) || 'png')
  const [scale, setScale] = useState(() => Number(localStorage.getItem('lc.scale')) || 2)
  const [progress, setProgress] = useState<number | null>(null)
  const [files, setFiles] = useState<File[] | null>(null)

  const first = comp.pages[0]
  const w = Math.round(first.width * scale)
  const h = Math.round(first.height * scale)
  const tooBig = format !== 'png' && format !== 'pdf' && w * h > MAX_CANVAS_AREA

  const run = async () => {
    localStorage.setItem('lc.format', format)
    localStorage.setItem('lc.scale', String(scale))
    setFiles(null)
    setProgress(0)
    try {
      const { exportComposition } = await import('../engine/export')
      const r = await exportComposition(comp, { format, scale, title: doc.title }, setProgress)
      if (r.scale < scale) toast(t('imageTooBig', { s: r.scale.toFixed(1) }))
      setFiles(r.files)
    } catch (e) {
      toast(t('failed', { msg: (e as Error).message }))
    } finally {
      setProgress(null)
    }
  }

  const share = async () => {
    if (!files) return
    if (!canShareFiles(files)) {
      toast(t('shareUnsupported'))
      files.forEach(downloadFile)
      return
    }
    try {
      await shareFiles(files, doc.title)
    } catch (e) {
      toast(t('failed', { msg: (e as Error).message }))
    }
  }

  const canShare = files ? canShareFiles(files) : false
  const canCopy = !!files && files.length === 1 && files[0].type === 'image/png' && typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

  const copy = async () => {
    if (!files) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': files[0] })])
      toast(t('copied'))
    } catch (e) {
      toast(t('failed', { msg: (e as Error).message }))
    }
  }

  return (
    <Panel
      title={title}
      onClose={onClose}
      footer={
        files ? (
          <div className="result" style={{ flex: 1 }}>
            {canCopy && !canShare && (
              <button className="btn accent" onClick={copy}>
                <Icon.copy /> {t('copyImage')}
              </button>
            )}
            {canShare && (
              <button className="btn accent" onClick={share}>
                <Icon.share /> {t('share')}
              </button>
            )}
            {files.length > 1 ? (
              <>
                <button className={'btn' + (canShare ? '' : ' primary')} onClick={async () => downloadFile(await (await import('../engine/export')).zipFiles(files, doc.title))}>
                  <Icon.download /> {t('zip')}
                </button>
                <button className="btn ghost" onClick={() => files.forEach((f, i) => setTimeout(() => downloadFile(f), i * 250))}>
                  {t('download')} × {files.length}
                </button>
              </>
            ) : (
              <button className={'btn' + (canShare ? '' : ' primary')} onClick={() => downloadFile(files[0])}>
                <Icon.download /> {t('download')} · {(files[0].size / 1024 / 1024).toFixed(1)} MB
              </button>
            )}
          </div>
        ) : (
          <button className="btn primary" style={{ flex: 1, height: 44 }} disabled={progress !== null} onClick={run}>
            {progress !== null ? t('exporting') : t('makeImages')}
          </button>
        )
      }
    >
      <div className="export-preview">
        {comp.pages.slice(0, 12).map((p) => (
          <PageCanvas key={p.index} comp={comp} page={p} width={comp.settings.mode === 'long' ? 90 : 112} eager />
        ))}
      </div>
      <div className="field">
        <span className="label">{t('format')}</span>
        <div className="chips">
          {FORMATS.map((f) => (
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
        {format === 'png' && w * h * comp.pages.length > 14_000_000 && <p className="hint">{t('pngLarge')}</p>}
      </div>
      {progress !== null && (
        <div className="progress" aria-label={t('exporting')}>
          <i style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {files && (
        <p className="hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Icon.check /> {files.map((f) => f.name).join(', ').slice(0, 120)}
        </p>
      )}
    </Panel>
  )
}
