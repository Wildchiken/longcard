import { useEffect, useState } from 'react'
import { translate, useLang, useT, type Lang } from '../i18n'
import { getTheme } from '../themes'
import { useDocs } from '../store/docs'
import { useToast } from './hooks'
import { Icon } from './icons'
import { Panel } from './Panel'

export function relTime(lang: Lang, t: number) {
  const d = Date.now() - t
  if (d < 60_000) return translate(lang, 'justNow')
  if (d < 3_600_000) return translate(lang, 'minutesAgo', { n: Math.floor(d / 60_000) })
  if (d < 86_400_000) return translate(lang, 'hoursAgo', { n: Math.floor(d / 3_600_000) })
  return new Date(t).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en', { month: 'short', day: 'numeric', year: 'numeric' })
}

function Swatch({ themeId }: { themeId: string }) {
  const th = getTheme(themeId)
  return (
    <span className="swatch" aria-hidden>
      {th.swatch.map((c) => (
        <i key={c} style={{ background: c }} />
      ))}
    </span>
  )
}

export function Library({ onClose, initialTab = 'docs' }: { onClose: () => void; initialTab?: 'docs' | 'versions' }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { docs, doc, versions, open, create, remove, restore, loadVersions, snapshot } = useDocs()
  const toast = useToast((s) => s.show)
  const [tab, setTab] = useState(initialTab)
  useEffect(() => {
    if (tab === 'versions') void loadVersions()
  }, [tab, loadVersions, doc?.id])

  const reason = { auto: t('reasonAuto'), manual: t('reasonManual'), export: t('reasonExport'), restore: t('reasonRestore') }

  return (
    <Panel
      title={t('library')}
      onClose={onClose}
      tabs={
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'docs'} onClick={() => setTab('docs')}>
            {t('library')}
          </button>
          <button role="tab" aria-selected={tab === 'versions'} onClick={() => setTab('versions')}>
            {t('versions')}
          </button>
        </div>
      }
      footer={
        tab === 'docs' ? (
          <button
            className="btn primary"
            style={{ flex: 1 }}
            onClick={async () => {
              await create()
              onClose()
            }}
          >
            <Icon.plus /> {t('newDoc')}
          </button>
        ) : (
          <button className="btn" style={{ flex: 1 }} onClick={() => void snapshot('manual').then(() => toast(t('versionSaved')))}>
            <Icon.history /> {t('saveVersion')}
          </button>
        )
      }
    >
      {tab === 'docs' ? (
        <ul className="doc-list">
          {docs.map((d) => (
            <li
              key={d.id}
              className={'doc-item' + (d.id === doc?.id ? ' current' : '')}
              onClick={async () => {
                await open(d.id)
                onClose()
              }}
            >
              <Swatch themeId={d.settings.themeId} />
              <div className="t">
                <b>{d.title || t('untitled')}</b>
                <small>
                  {t('edited', { t: relTime(lang, d.updatedAt) })} · {t('chars', { n: d.content.replace(/\s/g, '').length })}
                </small>
              </div>
              <button
                className="btn ghost icon"
                aria-label={t('delete')}
                onClick={(e) => {
                  e.stopPropagation()
                  if (confirm(t('confirmDelete', { title: d.title || t('untitled') }))) void remove(d.id)
                }}
              >
                <Icon.trash />
              </button>
            </li>
          ))}
        </ul>
      ) : versions.length === 0 ? (
        <p className="empty">{t('noVersions')}</p>
      ) : (
        <ul className="doc-list">
          {versions.map((v) => (
            <li key={v.id} className="doc-item" style={{ cursor: 'default' }}>
              <Swatch themeId={v.settings.themeId} />
              <div className="t">
                <b>{v.title || t('untitled')}</b>
                <small>
                  {relTime(lang, v.createdAt)} · {reason[v.reason]} · {t('chars', { n: v.content.replace(/\s/g, '').length })}
                </small>
              </div>
              <button
                className="btn"
                onClick={async () => {
                  await restore(v)
                  toast(t('restored'))
                }}
              >
                {t('restore')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export { Swatch }
