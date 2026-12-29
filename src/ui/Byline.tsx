import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { Row, Switch, Toggle } from './parts'

/** The same credit and watermark belong to all three editions. */
export function Signature() {
  const t = useT()
  const { signature, showSignature, showDate } = useDocs((s) => s.doc!.settings)
  const set = useDocs((s) => s.setSettings)
  return (
    <div className="save-sign">
      <div className="row">
        <label className="row-label" htmlFor="sig">
          {t('signature')}
        </label>
        <Switch label={t('showSignature')} on={showSignature} set={(v) => set({ showSignature: v })} />
      </div>
      <input
        className="input"
        id="sig"
        value={signature}
        placeholder={t('signaturePh')}
        disabled={!showSignature}
        enterKeyHint="done"
        autoComplete="off"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onChange={(e) => set({ signature: e.target.value })}
      />
      <Toggle label={t('date')} on={showDate} set={(v) => set({ showDate: v })} />
    </div>
  )
}

export function Watermark() {
  const t = useT()
  const watermark = useDocs((s) => s.doc!.settings.watermark)
  const set = useDocs((s) => s.setSettings)
  return (
    <Row label={t('watermark')}>
      <input
        className="input"
        aria-label={t('watermark')}
        value={watermark}
        placeholder={t('watermarkPh')}
        enterKeyHint="done"
        autoComplete="off"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onChange={(e) => set({ watermark: e.target.value })}
      />
    </Row>
  )
}
