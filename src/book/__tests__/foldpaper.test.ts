import { describe, expect, it } from 'vitest'
import { parseMarkdown, wordsOf } from '../../engine/parse'
import { written } from '../../engine/__tests__/written'
import { importFoldpaper } from '../foldpaper'

const project = () => ({
  version: 1,
  paper: 'A3',
  numbers: false,
  name: '小小旅行',
  pages: Array.from({ length: 8 }, (_, i) => ({
    title: '第' + (i + 1) + '站',
    body: '记事' + (i + 1),
    image: '',
    graphic: -1,
  })),
})
const open = (data: unknown) => importFoldpaper(new File([JSON.stringify(data)], 'test.foldpaper', { type: 'application/json' }))

describe('An editable copy from Foldpaper', () => {
  it('carries the paper and separation, no signature or extra date', async () => {
    const doc = await open(project())
    expect(doc.title).toBe('小小旅行')
    expect(doc.settings).toMatchObject({ bookPaper: 'A3', mode: 'book', pageNumbers: false, showDate: false, showSignature: false, cover: false })
    const { pages, words } = written(doc.content, 'book', doc.settings)
    expect(pages).toHaveLength(8)
    words.forEach((w, i) => expect(w).toContain('记事' + (i + 1)))
  })
  it('translates the source headings, quotes, lists and bold, treating image syntax as plain text', async () => {
    const src = project()
    src.pages[1].body = '## 一路往下\n**海风**来了。\n> 坐船\n- 水\n- 面包\n![](lc:other)\n<img src="photo">'
    src.pages[2].body = '+++'
    const blocks = parseMarkdown((await open(src)).content)
    expect(blocks.filter((b) => b.type === 'heading').map(wordsOf)).toContain('一路往下')
    expect(blocks.some((b) => b.type === 'paragraph' && b.runs.some((r) => r.bold && r.text === '海风'))).toBe(true)
    expect(blocks.some((b) => b.type === 'paragraph' && b.quote > 0)).toBe(true)
    expect(blocks.filter((b) => b.type === 'listItem')).toHaveLength(2)
    expect(blocks.filter((b) => b.type === 'image')).toHaveLength(0)
    expect(blocks.filter((b) => b.type === 'pagebreak')).toHaveLength(7)
  })
  it('does not turn trailing blanks into extra manuscripts or markers', async () => {
    const src = project()
    for (const p of src.pages.slice(3)) p.title = p.body = ''
    const doc = await open(src)
    expect(parseMarkdown(doc.content).filter((b) => b.type === 'pagebreak')).toHaveLength(2)
    expect(written(doc.content, 'book', doc.settings).pages).toHaveLength(3)
  })
  it('rejects incomplete books, external images and malformed photos', async () => {
    const src = project()
    for (const bad of [null, { ...src, version: 3 }, { ...src, paper: 'constructor' }, { ...src, pages: src.pages.slice(1) }])
      await expect(open(bad)).rejects.toThrow()
    for (const image of ['https://example.org/pic.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AAAA']) {
      src.pages[5].image = image
      await expect(open(src)).rejects.toThrow()
    }
  })
})
