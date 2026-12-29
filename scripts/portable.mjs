// A double-clickable build for file://. Reuse the exact glyph sets and
// layouts of the web app. No service worker, asset fetches or external JS.
import { writeFile, readFile, rename, stat } from 'node:fs/promises'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { plan, piece, cutAll } from './cut-fonts.mjs'

const target = 'Longcard.html'
const { table, files } = plan()
const virtual = new Map([
  ['virtual:fonts', 'export default JSON.parse(' + JSON.stringify(JSON.stringify(table)) + ')'],
  ['virtual:pwa-register/react', 'export function useRegisterSW() {}'],
])
const bundle = await build({
  configFile: false,
  publicDir: false,
  mode: 'portable',
  plugins: [
    {
      name: 'longcard:portable',
      resolveId: (id) => (virtual.has(id) ? '\0' + id : undefined),
      load: (id) => (id.startsWith('\0') ? virtual.get(id.slice(1)) : undefined),
    },
    react(),
  ],
  build: {
    target: 'es2022',
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 1400,
    rolldownOptions: { input: 'src/main.tsx', output: { codeSplitting: false } },
  },
})
const js = bundle.output.find((o) => o.type === 'chunk' && o.isEntry)
const css = bundle.output.find((o) => o.fileName.endsWith('.css'))
if (!js || !css || bundle.output.length !== 2 || js.imports.length || js.dynamicImports.length)
  throw new Error('Unexpected external asset in portable build: ' + bundle.output.map((o) => o.fileName).join(', '))

// Parse one font at a time, only on demand, not 70 MB of JS at startup.
await cutAll({ table, files })
const faces = new Map()
for (const f of files) {
  const [dir, name] = f.path.split('/')
  if (!faces.has(dir)) faces.set(dir, {})
  faces.get(dir)[name] = Buffer.from(await piece(table.dir, f)).toString('base64')
}
const fonts = Array.from(faces, ([dir, parts]) => '<script type="application/json" id="lc-font-' + dir + '">' + JSON.stringify(parts) + '</script>')
const licenses = [
  'LICENSE',
  'public/fonts-license.txt',
  ...['react', 'react-dom', 'scheduler', 'marked', 'zustand', 'idb', 'fflate'].map((pkg) => 'node_modules/' + pkg + '/LICENSE'),
]
const notices = await Promise.all(licenses.map(async (file) => file + '\n\n' + (await readFile(file, 'utf8'))))
let html = (await readFile('index.html', 'utf8'))
  .replace(/^.*(?:rel="canonical"|property="og:|name="twitter:).*[\r\n]+/gm, '')
  .replace('</head>', () => '<style>' + css.source + '</style>\n  </head>')
for (const icon of ['favicon-64.png', 'apple-touch-icon.png']) {
  html = html.replace('/' + icon, 'data:image/png;base64,' + (await readFile('public/' + icon)).toString('base64'))
}
const slot = '<script type="module" src="/src/main.tsx"></script>'
if (!html.includes(slot)) throw new Error('Cannot locate the app entry point in index.html')
html = html.replace(slot, () =>
  [
    '<!--\n' + notices.join('\n\n').replaceAll('--', '- -') + '\n-->',
    ...fonts,
    '<script type="module">' + js.code.replace(/<\/script/gi, '<\\/script') + '</script>',
  ].join('\n'),
)
await writeFile(target + '.part', html)
await rename(target + '.part', target)
console.log(target, ((await stat(target)).size / 1048576).toFixed(1) + ' MiB,', files.length, 'embedded font files')
