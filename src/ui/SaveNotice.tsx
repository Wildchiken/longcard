import { useEffect, useState } from 'react'
import { downloadFile } from '../engine/share'
import { useT, type Key } from '../i18n'
import { StoreError } from '../store/db'
import { useDocs } from '../store/docs'
import { local } from '../store/local'
import { useToast } from './hooks'

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // apps that show web pages often keep the clipboard to themselves; this way still works there
    const box = document.createElement('textarea')
    box.value = text
    document.body.append(box)
    box.select()
    const done = document.execCommand('copy')
    box.remove()
    return done
  }
}

/** What to say when a file could not be taken in: what `file` says of it, unless it was fine and could not be stored. */
export const blame = (e: unknown, file: Key): Key => (e instanceof StoreError ? (e.why === 'full' ? 'noRoomFile' : 'notStored') : file)

/** Ways to take the words along, whatever happens to the page: the open text, or a file with everything. */
export function TakeAlong() {
  const t = useT()
  const [said, setSaid] = useState('')
  const backup = async () => {
    try {
      const { makeBackup } = await import('../store/backup')
      const r = await makeBackup()
      downloadFile(r.file)
      local.set('lc.lastBackup', String(Date.now()))
      setSaid(r.lost ? t('backupLost', { n: r.lost }) : t('backupDone', { n: r.docs }))
    } catch {
      setSaid(t('backupBad'))
    }
  }
  return (
    <>
      <button className="btn sm" onClick={() => void copy(useDocs.getState().doc?.content ?? '').then((ok) => setSaid(t(ok ? 'copied' : 'copyBad')))}>
        {t('copyText')}
      </button>
      <button className="btn sm" onClick={() => void backup()}>
        {t('takeBackup')}
      </button>
      {said && <span role="status">{said}</span>}
    </>
  )
}

const WHY = { full: 'noRoom', blocked: 'noStore', unread: 'notRead', other: 'notKept' } satisfies Record<string, Key>

/** Stays as long as something cannot be saved: what is the matter, and what to do about it. */
export function SaveNotice() {
  const t = useT()
  const saveFailed = useDocs((s) => s.saveFailed)
  const bothKept = useDocs((s) => s.bothKept)
  const flush = useDocs((s) => s.flush)
  const toast = useToast((s) => s.show)
  useEffect(() => {
    if (bothKept) toast(t('bothKept'))
  }, [bothKept]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!saveFailed) return null
  return (
    <div className="notice" role="alert">
      <span>{t(WHY[saveFailed])}</span>
      <button className="btn sm" onClick={() => void flush().then((ok) => toast(t(ok ? 'saved' : 'stillNotKept')))}>
        {t('tryAgain')}
      </button>
      <TakeAlong />
    </div>
  )
}
