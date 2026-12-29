import { useEffect, useState } from 'react'
import type { BookFormat } from '../book/export'
import { sheet, volumes } from '../book/geometry'
import { printBook } from '../book/print'
import { imageSource } from '../engine/images'
import type { Composition } from '../engine/render'
import { canShareFiles, dataUrl, downloadFile, fromHomeScreen, mustHold, shareFiles } from '../engine/share'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { Signature, Watermark } from './Byline'
import { BookCanvas } from './BookCanvas'
import { BookOptions } from './BookOptions'
import { useToast } from './hooks'
import { Icon } from './icons'
import { Choices } from './parts'
import type { SaveProps } from './Save'
import { hasMouse } from './screen'
import { closeSheet } from './steps'

type Result = {
  comp: Composition
  format: BookFormat
  name: string
  files: File[]
  fallback: boolean
  images?: string[]
  zip?: File
}

export function BookSave({ comp, shell: Shell, leaving }: SaveProps) {
  const t = useT()
  const toast = useToast((s) => s.show)
  const doc = useDocs((s) => s.doc!)
  const current = doc.settings === comp.settings && doc.content === comp.content
  const hold = mustHold()
  const [format, setFormat] = useState<BookFormat>(hold ? 'png' : 'print')
  const [done, setDone] = useState<Result | null>(null)
  const [progress, setProgress] = useState(0)
  const [failure, setFailure] = useState(false)
  const [attempt, retry] = useState(0)
  const { bookPaper } = comp.settings
  const { w, h, pw, ph } = sheet(bookPaper)
  const n = volumes(comp.pages.length)
  const blank = n * 8 - comp.pages.length
  const [proof, setProof] = useState(0)
  const volume = Math.min(proof, n - 1)
  const missing = comp.blocks.some((b) => b.type === 'image' && !imageSource(b.src))
  const name = (doc.title || 'Longcard') + '-' + (format === 'read' ? t('bookReadName') : bookPaper)
  // Prepare the file before the tap. Mobile sharing requires a fresh user
  // gesture, and a late file for the previous paper must never escape.
  useEffect(() => {
    setDone(null)
    setProgress(0)
    setFailure(false)
    if (!current || missing || leaving) return
    const controller = new AbortController()
    const { signal } = controller
    const run = async () => {
      const { exportBook } = await import('../book/export')
      signal.throwIfAborted()
      const out = await exportBook(comp, format, name, signal, (x) => {
        if (!signal.aborted) setProgress(x)
      })
      const zip = out.files.length > 1 && !hold ? await (await import('../engine/export')).zipFiles(out.files, name) : undefined
      const images = hold ? await Promise.all(out.files.map(dataUrl)) : undefined
      if (!signal.aborted) setDone({ ...out, comp, format, name, zip, images })
    }
    const timer = setTimeout(
      () =>
        void run().catch(() => {
          if (!signal.aborted) setFailure(true)
        }),
      125,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [current, missing, comp, format, name, hold, attempt, leaving])
  const out = current && done?.comp === comp && done.format === format && done.name === name ? done : null
  const png = format === 'png'
  const probe = new File(['-'], png ? 'page.png' : 'book.pdf', { type: png ? 'image/png' : 'application/pdf' })
  const share = canShareFiles(out?.files ?? [probe])
  const first = share && (!hasMouse() || fromHomeScreen())
  const secondary = share && !(first && fromHomeScreen())
  const size = out ? ' · ' + (out.files.reduce((a, b) => a + b.size, 0) / 1048576).toFixed(1) + ' MB' : ''
  const save = (viaShare: boolean) => {
    if (!out) return
    if (viaShare)
      void shareFiles(out.files, doc.title)
        .then((sent) => {
          if (sent) toast(t('bookReady'))
        })
        .catch(() => toast(t('failed')))
    else {
      downloadFile(out.zip ?? out.files[0])
      toast(t('bookReady'))
    }
  }
  const action = first ? t(png ? 'share' : 'sharePdf') : out?.zip ? t('saveZip') : t('download') + ' ' + (png ? 'PNG' : 'PDF')
  const foot = missing ? (
    <p className="hint" role="alert">
      {t('bookMissing')}
    </p>
  ) : failure ? (
    <button className="btn primary save-go" onClick={() => retry((n) => n + 1)}>
      {t('tryAgain')}
    </button>
  ) : out?.images ? null : (
    <>
      <button className="btn primary save-go" aria-busy={!out} disabled={!out} onClick={() => save(first)}>
        {out ? (
          <>
            {first ? <Icon.share /> : <Icon.download />}
            {action}
          </>
        ) : (
          <>
            <i className="fill" style={{ scale: progress + ' 1' }} />
            <span>
              {t('exporting')} {Math.round(progress * 100)}%
            </span>
          </>
        )}
      </button>
      {(secondary || format !== 'read') && !hold && (
        <div className="save-more">
          {secondary && (
            <button className="btn" disabled={!out} onClick={() => save(!first)}>
              {first ? <Icon.download /> : <Icon.share />}
              {t(first ? (out?.zip ? 'saveZip' : 'saveFile') : 'shareTo')}
            </button>
          )}
          {format !== 'read' && (
            <button
              className="btn"
              disabled={!out}
              onClick={() => {
                try {
                  printBook(comp)
                } catch {
                  toast(t('bookFailed'))
                }
              }}
            >
              <Icon.printer />
              {t('bookPrintNow')}
            </button>
          )}
        </div>
      )}
    </>
  )
  return (
    <Shell name="save" title={t('bookSave')} onClose={closeSheet} foot={foot} leaving={leaving}>
      <div className="book-output">
        {!hold && (
          <Choices
            className="seg book-format"
            label={t('bookOutput')}
            value={format}
            onPick={setFormat}
            options={[
              { id: 'print', name: t('bookPrint') },
              { id: 'read', name: t('bookReadPDF') },
              { id: 'png', name: t('bookPNG') },
            ]}
          />
        )}
        {!out?.images && (
          <div className="book-proof">
            {n > 1 && (
              <select aria-label={t('bookCheck')} value={volume} onChange={(e) => setProof(Number(e.target.value))}>
                {Array.from({ length: n }, (_, i) => (
                  <option key={i} value={i}>
                    {t('bookVolume', { n: i + 1 })} / {n}
                  </option>
                ))}
              </select>
            )}
            {format === 'read' ? (
              <div className="book-grid-proof">
                {Array.from({ length: 8 }, (_, at) => (
                  <span key={at} style={{ aspectRatio: pw / ph }}>
                    <BookCanvas comp={comp} at={volume * 8 + at} width={90} />
                  </span>
                ))}
              </div>
            ) : (
              <div className="book-proof-sheet" style={{ aspectRatio: w / h }}>
                <BookCanvas comp={comp} at={volume} width={280} whole />
              </div>
            )}
            <strong>
              {format === 'read' ? t(blank ? 'bookReadInfo' : 'bookReadFull', { n: 8 * n, blank }) : t('bookSheetInfo', { paper: bookPaper, n })}
            </strong>
            <small>
              {format === 'read' ? pw + ' × ' + ph : w + ' × ' + h} mm · {format === 'print' ? 450 : 300} dpi{size}
            </small>
          </div>
        )}
        {format !== 'read' && <BookOptions compact />}
        {n > 1 && <p className="hint">{t('bookAll', { n })}</p>}
        {blank > 0 && format !== 'read' && <p className="hint">{t('bookPadded', { n: blank })}</p>}
        {format !== 'read' && <p className="hint">{t('bookPrintHow')}</p>}
        <details className="book-credit">
          <summary>
            {t('signature')} · {t('dateShort')} · {t('watermark')}
            {((doc.settings.showSignature && doc.settings.signature) || doc.settings.watermark) && (
              <span>{[doc.settings.showSignature ? doc.settings.signature : '', doc.settings.watermark].filter(Boolean).join(' · ')}</span>
            )}
          </summary>
          <div>
            <Signature />
            <Watermark />
          </div>
        </details>
        {out?.fallback && <p className="hint">{t('fontsMissing')}</p>}
        {failure && (
          <p className="hint" role="alert">
            {t('bookFailed')}
          </p>
        )}
        {hold && (
          <div className="hold">
            <p>{t('bookUnavailable')}</p>
            {out?.images?.map((src, i) => (
              <img key={i} src={src} alt={t('bookVolume', { n: i + 1 })} />
            ))}
          </div>
        )}
      </div>
    </Shell>
  )
}
