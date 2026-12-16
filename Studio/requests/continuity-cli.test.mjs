// Opt-in contract test for the installed Codex binary. Only synthetic data,
// a temporary home with no login, and a loopback Responses provider.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'
import { orders } from '../orders.mjs'
import { journalDetails } from './codex-activity.mjs'
import { verifiedTurns } from './continuity.mjs'
import { startSteerable } from './steer-runtime.mjs'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'studio-cli-')))
const home = join(root, 'codex')
const project = join(root, 'sample')
const dir = join(root, 'journal')
mkdirSync(home)
mkdirSync(project)
mkdirSync(join(project, '.git'))
writeFileSync(join(project, 'index.html'), '<title>Studio Sample</title>')
const env = { PATH: process.env.PATH, HOME: root, CODEX_HOME: home, TMPDIR: root }
const inputs = []
const note = 'Preserved copper trim. Check at dusk.'
const api = createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/responses') return res.writeHead(404).end()
  const raw = []
  for await (const part of req) raw.push(part)
  const bytes = Buffer.concat(raw)
  const body = req.headers['content-encoding'] === 'zstd' ? zstdDecompressSync(bytes) : bytes
  inputs.push(JSON.stringify(JSON.parse(body).input))
  const item = {
    type: 'message', role: 'assistant', id: 'msg_' + inputs.length, phase: 'final_answer',
    content: [{ type: 'output_text', text: 'Synthetic answer ' + inputs.length +
      '\nStudio handoff: ' + note + '\nStudio delivery: unchanged' }],
  }
  const id = 'resp_' + inputs.length
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (const event of [
    { type: 'response.created', response: { id } },
    { type: 'response.output_item.added', output_index: 0, item },
    { type: 'response.output_item.done', output_index: 0, item },
    { type: 'response.completed', response: { id, status: 'completed', output: [item] } },
  ]) res.write('data: ' + JSON.stringify(event) + '\n\n')
  res.end()
})
api.listen(0, '127.0.0.1')
await once(api, 'listening')
writeFileSync(join(home, 'config.toml'), `model_provider="mock"
model="gpt-5.4"
approval_policy="never"
sandbox_mode="read-only"
[model_providers.mock]
name="mock"
base_url="http://127.0.0.1:${api.address().port}/v1"
wire_api="responses"
supports_websockets=false
`)

let adapter, exited
function start() {
  adapter = orders({
    dir, host: 'fake', projects: () => [{ ...app, id: 'sample', root: project }], ready: async () => true,
    readActivity: () => [],
    readJournal: (ids, _, turns) => journalDetails(ids, home, turns),
    verifyHistory: (jobs, path) => verifiedTurns(jobs, path, home),
    run: ctx => startSteerable({
      ...ctx, cli: 'codex', env,
      launch(...args) {
        const child = spawn(...args)
        exited = once(child, 'exit')
        return child
      },
    }),
  })
}
const app = { id: createHash('sha256').update('sample').digest('hex').slice(0, 24),
  name: 'Sample', platform: 'web', version: '1', build: 'test' }
start()
async function send(body) {
  const method = body ? 'POST' : 'GET'
  return adapter({
    method, url: '/windpost/orders',
    headers: { host: 'fake', origin: 'http://fake', 'sec-fetch-site': 'same-origin',
      'x-windpost': '1', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)) },
  }, (result, type, status = 200) => {
    assert.equal(status, 200)
    assert(!JSON.stringify(result).includes('"launch"'))
    return result
  })
}
async function post(request) {
  const command = { ...app, key: randomUUID(), request, world: 'mirage', object: 'office' }
  const count = inputs.length
  assert.equal((await send(command)).key, command.key)
  assert.equal((await send(command)).key, command.key)
  await exited
  const snapshot = await send()
  assert.equal(snapshot.jobs.find(j => j.key === command.key).state, 'finished')
  assert.doesNotMatch(JSON.stringify(snapshot), /coral|Synthetic answer|Preserved copper/)
  assert.equal(inputs.length, count + 1)
  return inputs.at(-1)
}
try {
  assert.doesNotMatch(await post('Adjust the coral lights'), /Preserved copper/)
  start()
  const followUp = await post('Make it warmer')
  assert.match(followUp, /coral lights/)
  assert.match(followUp, /Synthetic answer 1/)
  const unrelated = await post('Add an independent mailbox')
  assert.doesNotMatch(unrelated, /coral lights|Synthetic answer/)
  assert.ok(unrelated.includes(note))
  assert.doesNotMatch(await post('/fresh Replace flooring'), /\/fresh|Preserved copper|Synthetic answer/)
  start()
  const next = await post('Try it again')
  assert.match(next, /Synthetic answer 4/)
  assert.doesNotMatch(next, /coral lights|Synthetic answer [123]/)
  assert.doesNotMatch(readFileSync(join(dir, 'threads.jsonl'), 'utf8'), /coral lights|Synthetic answer/)
  assert.equal(new Set((await send()).jobs.map(j => j.thread)).size, 5)
  console.log('PASS real CLI history, isolated follow-ups, one turn per retry key, handoffs and reset')
} finally {
  api.close()
}
