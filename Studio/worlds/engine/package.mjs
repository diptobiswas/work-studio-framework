import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const here = fileURLToPath(new URL('../', import.meta.url))
const read = (f) => readFileSync(f, 'utf8')
export async function pack(data, adapter, aliases = {}, icon = 'data:,') {
  const js = await build({
    entryPoints: [join(here, 'walk.js')],
    bundle: true,
    alias: { 'world:adapter': join(here, adapter), ...aliases },
    minify: true,
    format: 'iife',
    target: 'es2022',
    loader: { '.webp': 'dataurl' },
    write: false,
  })
  const license = read(join(here, 'node_modules/three/LICENSE'))
  const html = read(join(here, 'index.html'))
    .replace('/*STYLE*/', () => read(join(here, 'style.css')))
    .replace('/*JSON*/', () => JSON.stringify(data).replaceAll('<', '\\u003c'))
    .replace('/*APP*/', () => js.outputFiles[0].text.replace(/[ \t]+$/gm, ''))
    .replace('data:image/png;base64,STUDIO-ICON', () => icon)
    .replace('THREE-LICENSE', () => license)
  return html
}
export function serve(html, port) {
  const server = createServer((req, res) => {
    if (req.url !== '/' || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(typeof html === 'function' ? html() : html)
  })
  server.on('error', (err) => {
    console.error(err.message)
    process.exitCode = 1
  })
  return server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'))
}
