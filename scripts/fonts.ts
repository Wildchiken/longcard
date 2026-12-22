import type { Plugin } from 'vite'
import { cutAll, piece, plan } from './cut-fonts.mjs'

/**
 * `import table from 'virtual:fonts'`: which file holds which characters.
 * The files are served from, or written to, fonts/<version>/<face>/<number>.woff2.
 */
export function fonts(): Plugin {
  let made: ReturnType<typeof plan> | undefined
  const get = () => (made ??= plan())
  let ssr = false
  return {
    name: 'longcard:fonts',
    configResolved: (c) => void (ssr = !!c.build.ssr),
    resolveId: (id) => (id === 'virtual:fonts' ? '\0virtual:fonts' : undefined),
    load: (id) => (id === '\0virtual:fonts' ? `export default JSON.parse(${JSON.stringify(JSON.stringify(get().table))})` : undefined),
    configureServer(server) {
      const { table, files } = get()
      const by = new Map(files.map((f) => [f.path, f]))
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0].split(`fonts/${table.dir}/`)[1]
        const file = path && by.get(path)
        if (!file) return next()
        piece(table.dir, file).then((data) => {
          res.setHeader('Content-Type', 'font/woff2')
          res.setHeader('Cache-Control', 'max-age=31536000, immutable')
          res.end(data)
        }, next)
      })
    },
    async generateBundle() {
      if (ssr) return
      const all = get()
      await cutAll(all)
      for (const f of all.files) this.emitFile({ type: 'asset', fileName: `fonts/${all.table.dir}/${f.path}`, source: await piece(all.table.dir, f) })
    },
  }
}
