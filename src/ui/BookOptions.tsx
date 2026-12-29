import { papers, sheet } from '../book/geometry'
import { bookCanBalance } from '../engine/layout'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { Choices, Row, Toggle } from './parts'

export function BookOptions({ compact = false, manuscript }: { compact?: boolean; manuscript?: Composition | null }) {
  const t = useT()
  const { bookPaper, bookMargin, bookGuides, bookBalance } = useDocs((s) => s.doc!.settings)
  const manual = manuscript?.blocks.some((b) => b.type === 'pagebreak')
  const balance = manuscript && manuscript.pages.length <= 8 && bookCanBalance(manuscript)
  const set = useDocs((s) => s.setSettings)
  const { pw, ph } = sheet(bookPaper)
  return (
    <div className="book-options">
      <Row label={t('bookPaper')}>
        <Choices
          label={t('bookPaper')}
          value={bookPaper}
          options={(['A4', 'A3', 'Letter'] as const).map((id) => ({ id, name: id }))}
          onPick={(bookPaper) => set({ bookPaper })}
        />
      </Row>
      <Row label={t('bookMargin')}>
        <Choices
          label={t('bookMargin')}
          value={String(bookMargin)}
          options={[0, 3, 5].map((n) => ({ id: String(n), name: n + ' mm' }))}
          onPick={(n) => set({ bookMargin: Number(n) })}
        />
      </Row>
      <Row label={t('bookGuides')}>
        <Choices
          label={t('bookGuides')}
          value={bookGuides}
          options={[
            { id: 'full', name: t('bookFull') },
            { id: 'ticks', name: t('bookTicks') },
            { id: 'none', name: t('bookNone') },
          ]}
          onPick={(bookGuides) => set({ bookGuides })}
        />
      </Row>
      {manual && <p className="hint">{t('bookFixed')}</p>}
      {balance && <Toggle label={t('bookBalance')} on={bookBalance} set={(bookBalance) => set({ bookBalance })} />}
      {!compact && (
        <p className="hint">
          {papers[bookPaper].join(' × ')} mm　→　{pw} × {ph} mm
        </p>
      )}
      {!bookMargin && <p className="hint">{t('bookWhite')}</p>}
    </div>
  )
}
