import { describe, expect, it } from 'vitest'
import { dataUrl, mustHold } from '../share'

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC'

describe('browsers that can only save a picture by holding it', () => {
  it('are those inside other apps', () => {
    const inside = [
      `${IOS} Mobile/15E148 MicroMessenger/8.0.60(0x18003c2f) NetType/WIFI Language/zh_CN`,
      `${ANDROID} Build/UKQ1; wv) AppleWebKit/537.36 Version/4.0 Chrome/126.0.0.0 XWEB/1260183 Mobile Safari/537.36 MicroMessenger/8.0.49`,
      `${IOS} Mobile/15E148 QQ/9.0.60.620 V1_IPH_SQ_9.0.60_1_APP_A`,
      `${ANDROID}) AppleWebKit/537.36 Version/4.0 Chrome/109 MQQBrowser/6.2 TBS/046295 Mobile Safari/537.36 V1_AND_SQ_9.0.8 QQ/9.0.8.14755`,
      `${IOS} Mobile/15E148 Weibo (iPhone14,5__weibo__14.4.1__iphone__os18.5)`,
    ]
    // even if it says that it can share
    for (const ua of inside) for (const share of [true, false]) expect(mustHold(ua, share), ua).toBe(true)
  })

  it('are also apps that do not say who they are', () => {
    expect(mustHold(`${IOS} Mobile/15E148 aweme_30.1.0`, false)).toBe(true)
    expect(mustHold(`${ANDROID} Build/UKQ1; wv) AppleWebKit/537.36 Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36`, false)).toBe(true)
  })

  it('are not the same apps on a computer', () => {
    const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    expect(mustHold(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} MicroMessenger/7.0.20.1781(0x6700143B) NetType/WIFI MiniProgramEnv/Windows WindowsWechat/WMPF`, false)).toBe(false)
    expect(mustHold(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${chrome} MicroMessenger/6.8.0(0x16080000) MacWechat/3.8.9`, false)).toBe(false)
  })

  it('are not the browsers of a phone or a computer', () => {
    expect(mustHold(`${IOS} Version/18.5 Mobile/15E148 Safari/604.1`, true)).toBe(false)
    expect(mustHold(`${ANDROID}) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36`, true)).toBe(false)
    // QQ Browser is a browser of its own, and saves files
    expect(mustHold(`${ANDROID}) AppleWebKit/537.36 Version/4.0 Chrome/109 MQQBrowser/14.9 Mobile Safari/537.36`, false)).toBe(false)
    expect(mustHold('Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0', false)).toBe(false)
    expect(mustHold('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36', false)).toBe(false)
  })
})

it('writes a picture out as an address', async () => {
  expect(await dataUrl(new File(['hi'], 'a.jpg', { type: 'image/jpeg' }))).toBe('data:image/jpeg;base64,' + btoa('hi'))
})
