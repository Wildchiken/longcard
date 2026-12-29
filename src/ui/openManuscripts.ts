import { importFoldpaper, isFoldpaper } from '../book/foldpaper'
import { pastedText } from '../editor/md'
import { readText } from '../editor/photos'
import { useLang, useT } from '../i18n'
import { useDocs } from '../store/docs'
import { sampleFor } from '../store/sample'
import { useToast } from './hooks'
import { setTab } from './view'

export const acceptedTexts = '.txt,.md,.markdown,.foldpaper,.json,application/json,text/plain,text/markdown'

export function useOpenManuscripts(offerStyle?: () => void) {
  const t = useT()
  const toast = useToast((s) => s.show)
  /** Files open as separate documents. Keep a Foldpaper project intact
   * while making an editable copy in Longcard. */
  return async (files: File[]) => {
    const { doc, docs, create, setContent, erase } = useDocs.getState()
    if (!doc) return false
    const { id, content } = doc
    const empty = !content.trim()
    const sample = docs.length === 1 && content === sampleFor(useLang.getState().lang)
    const texts = files.filter((f) => isFoldpaper(f) || /^text\/(?:plain|markdown)$/.test(f.type) || /\.(?:txt|md|markdown)$/i.test(f.name))
    if (!texts.length) {
      toast(t('fileBad'))
      return false
    }
    let opened = false,
      book = false,
      failed = false
    for (const f of texts.reverse()) {
      if (isFoldpaper(f)) {
        try {
          const copy = await importFoldpaper(f)
          await create(copy.content, copy)
          book = opened = true
          setTab(null)
        } catch (e) {
          failed = true
          const why = (e as Error).message
          toast(t(why === 'noRoomFile' || why === 'notStored' || why === 'imageBad' ? why : 'bookImportBad'))
        }
        continue
      }
      const md = pastedText(await readText(f), true)
      if (!md.trim()) continue
      if (texts.length === 1 && empty && useDocs.getState().doc === doc) setContent(md, id)
      else await create(md)
      opened = true
    }
    if (!opened) return false
    const before = useDocs.getState().docs.find((d) => d.id === id)
    if (before && before.content === content && sample && !book && useDocs.getState().doc?.id !== id) await erase(id)
    if (book) {
      if (!failed) toast(t('bookImported'))
    } else offerStyle?.()
    return true
  }
}
