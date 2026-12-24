// Every picture of the README, and the one a shared link shows, from the app as it is now.
// npm run pictures [hero board reading type share buttons demo]   needs Google Chrome (or CHROME=path) and cwebp, img2webp
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { createServer } from 'vite'

const run = promisify(execFile)
const root = fileURLToPath(new URL('../../', import.meta.url))
const server = await createServer({ root, server: { port: 5317, host: 'localhost' }, logLevel: 'error' })
await server.listen()
const APP = server.resolvedUrls.local[0]
const asked = process.argv.slice(2)
const jobs = [['hero'], ['board'], ['reading'], ['type'], ['share'], ['buttons'], ...['desk', 'phone'].flatMap((k) => ['zh', 'en'].map((l) => ['demo', k, l]))].filter(([n]) => !asked.length || asked.includes(n))
// three at a time: more, and the recording begins to stutter
const work = async () => {
  for (let j; (j = jobs.shift()); ) {
    const { stdout } = await run('node', [fileURLToPath(new URL(`${j[0]}.mjs`, import.meta.url)), ...j.slice(1)], { cwd: root, env: { ...process.env, APP } }).catch((e) => ({ stdout: `${j.join(' ')} FAILED\n${e.stderr ?? e}` }))
    if (stdout.includes('FAILED')) process.exitCode = 1
    console.log(stdout.trim())
  }
}
await Promise.all([work(), work(), work()])
await server.close()
process.exit()
