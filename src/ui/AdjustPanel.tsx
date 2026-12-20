import { useRef, useState, type ReactNode } from 'react'
import { useLang, useT, type Key } from '../i18n'
import { useDocs } from '../store/docs'
import { originalOf, useStyles } from '../store/styles'
import { presetById } from '../style/presets'
import {
  DETAIL_OPTIONS,
  FONT_CHOICES,
  mergeSpec,
  readStyleFile,
  sameSpec,
  SIZE_RANGE,
  styleFile,
  type SpecPatch,
  type StyleSpec,
} from '../style/spec'
import { downloadFile } from '../engine/share'
import { useScheme, useToast, type Scheme } from './hooks'
import { Icon } from './icons'
import { OPTION_LABELS } from './labels'

function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sec" open={open}>
      <summary>
        {title}
        <Icon.chevron />
      </summary>
      <div className="sec-body">{children}</div>
    </details>
  )
}

function Slider({ label, k, spec, set }: { label: string; k: keyof StyleSpec['size']; spec: StyleSpec; set: (p: SpecPatch) => void }) {
  const [min, max, step] = SIZE_RANGE[k]
  const v = spec.size[k]
  const fmt = step < 0.1 ? v.toFixed(2) : step < 1 ? v.toFixed(1) : String(Math.round(v))
  const put = (n: number) => set({ size: { [k]: Math.min(max, Math.max(min, Math.round(n / step) * step)) } })
  const id = 'sz-' + k
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button className="btn icon sm" onClick={() => put(v - step)} aria-label={`${label} −`}>
          −
        </button>
        <output>
          {fmt}
          {k === 'line' ? '' : 'px'}
        </output>
        <button className="btn icon sm" onClick={() => put(v + step)} aria-label={`${label} +`}>
          +
        </button>
      </div>
      <input className="range" id={id} type="range" min={min} max={max} step={step} value={v} onChange={(e) => put(Number(e.target.value))} />
    </div>
  )
}

function Choice<K extends keyof typeof DETAIL_OPTIONS>({ label, k, spec, set }: { label: string; k: K; spec: StyleSpec; set: (p: SpecPatch) => void }) {
  const lang = useLang((s) => s.lang)
  const labels = OPTION_LABELS[k] as Record<string, { zh: string; en: string }>
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="chips">
        {(DETAIL_OPTIONS[k] as readonly string[]).map((o) => (
          <button key={o} className="chip" aria-pressed={spec.detail[k] === o} onClick={() => set({ detail: { [k]: o } as SpecPatch['detail'] })}>
            {labels[o][lang]}
          </button>
        ))}
      </div>
    </div>
  )
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input className="switch" type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  )
}

const COLOR_KEYS: [keyof StyleSpec['colors'], Key][] = [
  ['bg', 'cBg'],
  ['text', 'cText'],
  ['heading', 'cHeading'],
  ['accent', 'cAccent'],
  ['muted', 'cMuted'],
]

export function AdjustPanel({ onClose }: { onClose: () => void }) {
  const t = useT()
  const { lang, setLang } = useLang()
  const { scheme, set: setScheme } = useScheme()
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  const toast = useToast((s) => s.show)
  const { templates, fonts, saveTemplate, updateTemplate, removeTemplate, setDefault, addFont, removeFont } = useStyles()
  const s = doc.settings
  const spec = s.style
  const set = (p: SpecPatch) => setSettings({ style: mergeSpec(spec, p) })
  const original = originalOf(s.styleId)
  const edited = !original || !sameSpec(original, spec)
  const tplId = s.styleId.startsWith('tpl:') ? s.styleId.slice(4) : null
  const name = tplId ? templates.find((x) => x.id === tplId)?.spec.name : presetById(s.styleId)?.[lang]
  const [tplName, setTplName] = useState('')
  const fontInput = useRef<HTMLInputElement>(null)
  const styleInput = useRef<HTMLInputElement>(null)

  const fontOptions = [
    ...FONT_CHOICES.map((f) => ({ key: f.key, label: f[lang] })),
    ...fonts.map((f) => ({ key: `custom:${f.id}` as const, label: f.name })),
  ]

  const onFont = async (file: File | undefined) => {
    if (!file) return
    try {
      const f = await addFont(file)
      set({ fonts: { body: `custom:${f.id}` } })
      toast(t('fUploaded', { name: f.name }))
    } catch {
      toast(t('fBad'))
    }
  }

  const onImport = async (file: File | undefined) => {
    if (!file) return
    const imported = readStyleFile(await file.text())
    if (!imported) return toast(t('tplBad'))
    const name = imported.name || file.name.replace(/\.[^.]+$/, '')
    const tpl = saveTemplate({ ...imported, name })
    setSettings({ styleId: 'tpl:' + tpl.id, style: tpl.spec })
    toast(t('tplImported', { name }))
  }

  return (
    <aside className="adjust" aria-label={t('adjust')}>
      <header className="adjust-head">
        <div>
          <h2>{t('more')}</h2>
          <p className="hint">
            {t('current', { name: name || spec.name || t('untitled') })}
            {edited && original ? ` · ${t('modified')}` : ''}
          </p>
        </div>
        {edited && original && (
          <button className="btn sm" onClick={() => setSettings({ style: original })}>
            <Icon.reset /> {t('resetStyle')}
          </button>
        )}
        <button className="btn ghost icon" onClick={onClose} aria-label={t('close')}>
          <Icon.close />
        </button>
      </header>

      <div className="adjust-body">
        <Section title={t('secSize')} open>
          <Slider label={t('szTitle')} k="title" spec={spec} set={set} />
          <Slider label={t('szH2')} k="h2" spec={spec} set={set} />
          <Slider label={t('szBody')} k="body" spec={spec} set={set} />
          <Slider label={t('szLine')} k="line" spec={spec} set={set} />
          <Slider label={t('szPara')} k="para" spec={spec} set={set} />
        </Section>

        <Section title={t('secLayout')}>
          <Slider label={t('szPadX')} k="padX" spec={spec} set={set} />
          <Slider label={t('szPadY')} k="padY" spec={spec} set={set} />
          <Slider label={t('szTitleGap')} k="titleGap" spec={spec} set={set} />
        </Section>

        <Section title={t('secColor')}>
          <div className="colors">
            {COLOR_KEYS.map(([k, lab]) => (
              <label key={k} className="color">
                <input type="color" value={spec.colors[k]} onChange={(e) => set({ colors: { [k]: e.target.value } })} />
                <span>{t(lab)}</span>
              </label>
            ))}
          </div>
        </Section>

        <Section title={t('secFont')}>
          {(['heading', 'body'] as const).map((k) => (
            <div className="field" key={k}>
              <label className="label" htmlFor={'font-' + k}>
                {t(k === 'heading' ? 'fHeading' : 'fBody')}
              </label>
              <select className="input" id={'font-' + k} value={spec.fonts[k]} onChange={(e) => set({ fonts: { [k]: e.target.value as StyleSpec['fonts']['body'] } })}>
                {fontOptions.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <input ref={fontInput} type="file" hidden accept=".ttf,.otf,.woff,.woff2,font/*" onChange={(e) => (void onFont(e.target.files?.[0]), (e.target.value = ''))} />
          <button className="btn wide dashed" onClick={() => fontInput.current?.click()}>
            <Icon.upload /> {t('fUpload')}
          </button>
          <p className="hint">{t('fUploadHint')}</p>
          {fonts.length > 0 && (
            <ul className="mini-list">
              {fonts.map((f) => (
                <li key={f.id}>
                  <span>{f.name}</span>
                  <button className="btn ghost icon sm" aria-label={`${t('delete')} ${f.name}`} onClick={() => void removeFont(f.id)}>
                    <Icon.trash />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={t('secDetail')}>
          <Choice label={t('dTitleAlign')} k="titleAlign" spec={spec} set={set} />
          <Choice label={t('dTitleDeco')} k="titleDeco" spec={spec} set={set} />
          <Toggle label={t('dMeta')} on={spec.detail.meta} set={(v) => set({ detail: { meta: v } })} />
          <Toggle label={t('dLead')} on={spec.detail.lead} set={(v) => set({ detail: { lead: v } })} />
          <Choice label={t('dH2')} k="h2" spec={spec} set={set} />
          <Choice label={t('dQuote')} k="quote" spec={spec} set={set} />
          <Choice label={t('dHr')} k="hr" spec={spec} set={set} />
          <Choice label={t('dList')} k="list" spec={spec} set={set} />
          <Choice label={t('dMark')} k="mark" spec={spec} set={set} />
          <Toggle label={t('dIndent')} on={spec.detail.indent} set={(v) => set({ detail: { indent: v } })} />
          <Toggle label={t('dJustify')} on={spec.detail.justify} set={(v) => set({ detail: { justify: v } })} />
          <Toggle label={t('dDropCap')} on={spec.detail.dropCap} set={(v) => set({ detail: { dropCap: v } })} />
          <Toggle label={t('dHeadingBold')} on={spec.detail.headingBold} set={(v) => set({ detail: { headingBold: v } })} />
        </Section>

        <Section title={t('secPaper')}>
          <Choice label={t('dLayout')} k="layout" spec={spec} set={set} />
          <Choice label={t('dMasthead')} k="masthead" spec={spec} set={set} />
          <Choice label={t('dEndMark')} k="endMark" spec={spec} set={set} />
          <Choice label={t('dPaper')} k="paper" spec={spec} set={set} />
          <Choice label={t('dFrame')} k="frame" spec={spec} set={set} />
          <Choice label={t('dCover')} k="cover" spec={spec} set={set} />
          <Choice label={t('dFooter')} k="footer" spec={spec} set={set} />
          <Choice label={t('dNumber')} k="number" spec={spec} set={set} />
        </Section>

        <Section title={t('secSign')}>
          <div className="field">
            <label className="label" htmlFor="sig">
              {t('signature')}
            </label>
            <input className="input" id="sig" value={s.signature} placeholder={t('signaturePh')} onChange={(e) => setSettings({ signature: e.target.value })} />
          </div>
          <Toggle label={t('showSignature')} on={s.showSignature} set={(v) => setSettings({ showSignature: v })} />
          <Toggle label={t('date')} on={s.showDate} set={(v) => setSettings({ showDate: v })} />
          <Toggle label={t('pageNumbers')} on={s.pageNumbers} set={(v) => setSettings({ pageNumbers: v })} />
          <Toggle label={t('cover')} on={s.cover} set={(v) => setSettings({ cover: v })} />
          <div className="field">
            <label className="label" htmlFor="wm">
              {t('watermark')}
            </label>
            <input className="input" id="wm" value={s.watermark} placeholder={t('watermarkPh')} onChange={(e) => setSettings({ watermark: e.target.value })} />
          </div>
        </Section>

        <Section title={t('secTemplate')} open>
          <div className="row-field">
            <input
              className="input"
              aria-label={t('tplName')}
              placeholder={t('tplName')}
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              maxLength={24}
            />
            <button
              className="btn primary"
              onClick={() => {
                const nm = tplName.trim() || `${name || spec.name} ${templates.length + 1}`
                const tpl = saveTemplate({ ...spec, name: nm })
                setSettings({ styleId: 'tpl:' + tpl.id, style: tpl.spec })
                setTplName('')
                toast(t('tplSaved', { name: nm }))
              }}
            >
              {t('tplSave')}
            </button>
          </div>
          {tplId && edited && (
            <button
              className="btn wide"
              onClick={() => {
                const cur = templates.find((x) => x.id === tplId)
                updateTemplate(tplId, { ...spec, name: cur?.spec.name ?? spec.name })
                toast(t('tplUpdated'))
              }}
            >
              {t('tplUpdate')}
            </button>
          )}
          <button
            className="btn wide"
            onClick={() => {
              setDefault(s.styleId, spec)
              toast(t('tplDefaultSet'))
            }}
          >
            {t('tplDefault')}
          </button>
          <div className="two">
            <button className="btn" onClick={() => downloadFile(new File([styleFile({ ...spec, name: name || spec.name })], `${name || spec.name || 'style'}.longcard.json`, { type: 'application/json' }))}>
              <Icon.download /> {t('tplExport')}
            </button>
            <input ref={styleInput} type="file" hidden accept=".json,application/json" onChange={(e) => (void onImport(e.target.files?.[0]), (e.target.value = ''))} />
            <button className="btn" onClick={() => styleInput.current?.click()}>
              <Icon.upload /> {t('tplImport')}
            </button>
          </div>
          <p className="hint">{t('tplHint')}</p>
          {templates.length ? (
            <ul className="mini-list">
              {templates.map((x) => (
                <li key={x.id}>
                  <button className="link" onClick={() => setSettings({ styleId: 'tpl:' + x.id, style: x.spec })}>
                    <i className="dot" style={{ background: x.spec.colors.bg, borderColor: x.spec.colors.accent }} />
                    {x.spec.name}
                  </button>
                  <button
                    className="btn ghost icon sm"
                    aria-label={`${t('delete')} ${x.spec.name}`}
                    onClick={() => {
                      if (confirm(t('tplDelete', { name: x.spec.name }))) removeTemplate(x.id)
                    }}
                  >
                    <Icon.trash />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">{t('tplNone')}</p>
          )}
        </Section>

        <Section title={t('secApp')}>
          <div className="field">
            <span className="label">{t('language')}</span>
            <div className="chips">
              <button className="chip" aria-pressed={lang === 'zh'} onClick={() => setLang('zh')}>
                中文
              </button>
              <button className="chip" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
                English
              </button>
            </div>
          </div>
          <div className="field">
            <span className="label">{t('appearance')}</span>
            <div className="chips">
              {(['system', 'light', 'dark'] as Scheme[]).map((x) => (
                <button key={x} className="chip" aria-pressed={scheme === x} onClick={() => setScheme(x)}>
                  {t(x)}
                </button>
              ))}
            </div>
          </div>
        </Section>
      </div>
    </aside>
  )
}
