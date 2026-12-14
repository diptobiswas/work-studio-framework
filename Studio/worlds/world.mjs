#!/usr/bin/env node
import { copyFileSync, constants, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { compileWorld } from './engine/compiler.mjs'
import { develop } from './engine/dev.mjs'
import { serve } from './engine/package.mjs'

const help = `node Studio/worlds/world.mjs new FOLDER [--template starter|vault]
node Studio/worlds/world.mjs dev FOLDER [--port 4300]
node Studio/worlds/world.mjs check FOLDER [--quality draft|studio|final] [--recipe FILE]
node Studio/worlds/world.mjs build FOLDER [--quality NAME] [--recipe FILE] [--out FILE.html] [--serve] [--port 4300]
Build only trusted projects. scene.mjs is local Node code. runtime.js is bundled for the browser.`
async function run() {
  const {
    values: v,
    positionals: [action, dir, ...rest],
  } = parseArgs({
    allowPositionals: true,
    options: {
      template: { type: 'string' },
      help: { type: 'boolean' },
      serve: { type: 'boolean' },
      port: { type: 'string' },
      recipe: { type: 'string' },
      quality: { type: 'string' },
      out: { type: 'string' },
    },
  })
  if (v.help) return console.log(help)
  if (!dir || rest.length || !['new', 'build', 'check', 'dev'].includes(action)) throw Error(help)
  const folder = resolve(dir)
  if (action === 'new') {
    const name = v.template ?? 'starter'
    if (!['starter', 'vault'].includes(name) || Object.keys(v).some((k) => k !== 'template'))
      throw Error(help)
    const template = fileURLToPath(new URL('examples/' + name + '/', import.meta.url))
    if (existsSync(folder)) throw Error('Choose a new project folder.')
    mkdirSync(folder, { recursive: true })
    for (const file of ['world.json', 'scene.mjs', 'runtime.js']) {
      if (file === 'runtime.js' && !existsSync(join(template, file))) continue
      copyFileSync(join(template, file), join(folder, file), constants.COPYFILE_EXCL)
    }
    return console.log(pathToFileURL(folder).href)
  }
  if (v.template) throw Error(help)
  if (action === 'check' && (v.serve || v.out || v.port)) throw Error(help)
  if (v.out !== undefined && (!v.out.endsWith('.html') || existsSync(v.out)))
    throw Error('Choose a fresh .html file')
  const port = Number(v.port ?? 4300)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Use port 1024 to 65535')
  if (action === 'dev') {
    if (v.out || v.serve || v.recipe) throw Error(help)
    return develop(folder, { quality: v.quality }, port)
  }
  const start = performance.now()
  const { report, html } = await compileWorld(folder, { ...v, checkOnly: action === 'check' })
  console.log(JSON.stringify({ ...report, totalMs: Math.round(performance.now() - start) }))
  if (!html) return
  const home = fileURLToPath(new URL('../../.build/worlds/', import.meta.url))
  mkdirSync(home, { recursive: true })
  const file = v.out ? resolve(v.out) : join(mkdtempSync(join(home, 'world-')), 'index.html')
  writeFileSync(file, html, { flag: 'wx' })
  console.log(pathToFileURL(file).href)
  if (v.serve) serve(html, port)
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
