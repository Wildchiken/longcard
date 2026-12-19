import type { ReactNode } from 'react'
import type { Ratio } from '../engine/types'
import { useLang, useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useScheme, type Scheme } from './hooks'
import { Panel } from './Panel'

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

function Chips<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o.v} className="chip" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const RATIOS: Ratio[] = ['3:4', '4:5', '1:1', '9:16']

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const set = useDocs((s) => s.setSettings)
  const { lang, setLang } = useLang()
  const { scheme, set: setScheme } = useScheme()
  const s = doc.settings
  return (
    <Panel title={t('settings')} onClose={onClose}>
      <div className="field">
        <span className="label">{t('ratio')}</span>
        <Chips
          value={s.mode === 'long' ? 'long' : s.ratio}
          options={[{ v: 'long', label: t('long') }, ...RATIOS.map((r) => ({ v: r, label: r }))]}
          onChange={(v) => (v === 'long' ? set({ mode: 'long' }) : set({ mode: 'cards', ratio: v as Ratio }))}
        />
      </div>
      <div className="field">
        <label htmlFor="fs">
          {t('fontSize')} · {Math.round(s.fontScale * 100)}%
        </label>
        <input
          id="fs"
          className="range"
          type="range"
          min={0.8}
          max={1.35}
          step={0.05}
          value={s.fontScale}
          onChange={(e) => set({ fontScale: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <label htmlFor="sig">{t('signature')}</label>
        <input id="sig" className="input" value={s.signature} placeholder={t('signaturePh')} maxLength={40} onChange={(e) => set({ signature: e.target.value })} />
      </div>
      <div className="field">
        <Toggle label={t('showSignature')} checked={s.showSignature} onChange={(v) => set({ showSignature: v })} />
        <Toggle label={t('date')} checked={s.showDate} onChange={(v) => set({ showDate: v })} />
        <Toggle label={t('pageNumbers')} checked={s.pageNumbers} onChange={(v) => set({ pageNumbers: v })} />
        <Toggle label={t('cover')} hint={t('coverHint')} checked={s.cover} onChange={(v) => set({ cover: v })} />
      </div>
      <div className="field">
        <label htmlFor="wm">{t('watermark')}</label>
        <input id="wm" className="input" value={s.watermark} placeholder={t('watermarkPh')} maxLength={40} onChange={(e) => set({ watermark: e.target.value })} />
      </div>
      <div className="field">
        <span className="label">{t('language')}</span>
        <Chips value={lang} options={[{ v: 'zh', label: '中文' }, { v: 'en', label: 'English' }]} onChange={setLang} />
      </div>
      <div className="field">
        <span className="label">{t('appearance')}</span>
        <Chips<Scheme>
          value={scheme}
          options={[
            { v: 'system', label: t('system') },
            { v: 'light', label: t('light') },
            { v: 'dark', label: t('dark') },
          ]}
          onChange={setScheme}
        />
      </div>
    </Panel>
  )
}
