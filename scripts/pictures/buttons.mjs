import { OUT } from './bench.mjs'
import { writeFileSync } from 'node:fs'
const svg = (label, w, bg, fg, h = 46) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><rect width="${w}" height="${h}" rx="12" fill="${bg}"/><text x="${w / 2}" y="${h / 2 + 5.5}" text-anchor="middle" fill="${fg}" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei','Noto Sans CJK SC',sans-serif" font-size="16" font-weight="600">${label}</text></svg>\n`
writeFileSync(OUT + 'open-zh.svg', svg('打开 Longcard', 168, '#1a1a18', '#fff')); writeFileSync(OUT + 'open-zh-dark.svg', svg('打开 Longcard', 168, '#f3f3f1', '#1a1a18'))
writeFileSync(OUT + 'open-en.svg', svg('Open Longcard', 168, '#1a1a18', '#fff')); writeFileSync(OUT + 'open-en-dark.svg', svg('Open Longcard', 168, '#f3f3f1', '#1a1a18'))
