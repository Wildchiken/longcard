import { beforeEach, describe, expect, it } from 'vitest'
import { passPunctuation } from '../Editor'

// where the caret stands after the call, as text before it in its block
const from = (html: string, at: number) => {
  document.body.innerHTML = `<div id="r">${html}</div>`
  const root = document.getElementById('r')!
  const p = root.querySelector('p')!
  getSelection()!.collapse(p.firstChild, at)
  passPunctuation(root)
  const r = getSelection()!.getRangeAt(0)
  const before = document.createRange()
  before.setStart(p, 0)
  before.setEnd(r.startContainer, r.startOffset)
  return before.toString()
}

describe('a picture added at the end of a line', () => {
  beforeEach(() => getSelection()!.removeAllRanges())
  it('goes after the full stop', () => {
    expect(from('<p>We went home.</p>', 12)).toBe('We went home.')
    expect(from('<p>回家了。”</p>', 3)).toBe('回家了。”')
  })
  it('stays where words follow', () => {
    expect(from('<p>We went home.</p>', 7)).toBe('We went')
  })
})
