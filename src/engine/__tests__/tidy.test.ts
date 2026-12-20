import { describe, expect, it } from 'vitest'
import { tidyText } from '../tidy'

describe('tidyText', () => {
  it('turns half-width punctuation in Chinese into full-width', () => {
    expect(tidyText('人生叙事:好好学习,掌握知识,获得能力')).toBe('人生叙事：好好学习，掌握知识，获得能力')
    expect(tidyText('下雨的下午?')).toBe('下雨的下午？')
    expect(tidyText('这很重要(真的)')).toBe('这很重要（真的）')
  })
  it('drops the space typed after a Chinese full stop', () => {
    expect(tidyText('没有白活。 这套叙事')).toBe('没有白活。这套叙事')
  })
  it('leaves English, numbers and times alone', () => {
    expect(tidyText('Hello, world: 3.14 at 10:30')).toBe('Hello, world: 3.14 at 10:30')
    expect(tidyText('约 26.7% 的单位')).toBe('约 26.7% 的单位')
    expect(tidyText('用 AI, 也用 GPT (beta)')).toBe('用 AI, 也用 GPT (beta)')
  })
})
