import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { PassThrough } from 'node:stream'
import { createInterface } from 'node:readline'
import test from 'node:test'
import { startSteerable } from './steer-runtime.mjs'

function fixture(opts) {
  const server = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    exitCode: 0,
  })
  const packets = createInterface({ input: server.stdin })[
    Symbol.asyncIterator
  ]()
  const job = startSteerable({
    root: '/project',
    prompt: 'initial prompt',
    ...opts,
    launch: (_, args, options) => {
      assert.deepEqual(args, ['app-server', '--stdio'])
      assert.equal(options.cwd, '/project')
      return server
    },
  })
  const events = []
  createInterface({ input: job.stdout }).on('line', (line) =>
    events.push(JSON.parse(line)),
  )
  function send(...messages) {
    server.stdout.write(
      messages.map((msg) => JSON.stringify(msg) + '\n').join(''),
    )
  }
  async function read(method) {
    const packet = JSON.parse((await packets.next()).value)
    assert.equal(packet.method, method)
    return packet
  }
  async function initialize() {
    send({ id: (await read('initialize')).id, result: {} })
    await read('initialized')
    const start = await read('thread/start')
    send({ id: start.id, result: { thread: { id: 'selected' } } })
    const turn = await read('turn/start')
    return { start, turn }
  }
  return { job, events, send, read, initialize, closed: once(job, 'close') }
}

const done = {
  method: 'turn/completed',
  params: {
    threadId: 'selected',
    turn: { id: 'current', status: 'completed' },
  },
}
const started = (id) => ({
  id,
  result: { turn: { id: 'current', status: 'inProgress' } },
})
const item = (data) => ({
  method: 'item/completed',
  params: { threadId: 'selected', turnId: 'current', item: data },
})

test('Steer addresses only the active turn and requires a matching acknowledgement', async () => {
  const { job, send, read, initialize, events, closed } = fixture({
    kitchen: true,
  })
  const { start, turn } = await initialize()
  assert.deepEqual(start.params, { cwd: '/project', sandbox: 'workspace-write' })
  assert.equal(turn.params.effort, 'medium')
  assert.equal(turn.params.input[0].text, 'initial prompt')
  assert.equal(job.canSteer, false)
  send(started(turn.id), {
    method: 'item/commandExecution/requestApproval',
    id: 55,
    params: {},
  })
  assert.equal((await read(undefined)).error.code, -32601)
  assert.equal(job.canSteer, true)
  await assert.rejects(job.steer('other', 'wrong'))
  const a = job.steer('selected', 'first')
  const b = job.steer('selected', 'second')
  const first = await read('turn/steer')
  const second = await read('turn/steer')
  assert.deepEqual(first.params, {
    expectedTurnId: 'current',
    threadId: 'selected',
    input: [{ type: 'text', text: 'first', text_elements: [] }],
  })
  assert.equal(second.params.input[0].text, 'second')
  send(
    { id: second.id, result: { turnId: 'other' } },
    { id: first.id, result: { turnId: 'current' } },
  )
  await assert.rejects(b)
  await a
  const c = job.steer('selected', 'third')
  send({ id: (await read('turn/steer')).id, error: { message: 'private' } })
  await assert.rejects(c, /could not steer/)
  const unconfirmed = job.steer('selected', 'sent too late')
  send(done)
  await assert.rejects(unconfirmed)
  assert.deepEqual(await closed, [0])
  assert.equal(job.canSteer, false)
  await assert.rejects(job.steer('selected', 'late'))
  assert.deepEqual(events, [
    { type: 'thread.started', thread_id: 'selected' },
    { type: 'turn.completed' },
  ])
})

test('Preserve web sandbox and translate only this turn’s activity, even in one chunk', async () => {
  const { send, initialize, events, closed } = fixture()
  const { start, turn } = await initialize()
  assert.deepEqual(start.params, { cwd: '/project', sandbox: 'workspace-write' })
  assert.equal(turn.params.effort, undefined)
  send(
    started(turn.id),
    {
      method: 'turn/completed',
      params: { threadId: 'other', turn: { id: 'current', status: 'failed' } },
    },
    {
      method: 'turn/completed',
      params: {
        threadId: 'selected',
        turn: { id: 'stale', status: 'completed' },
      },
    },
    item({ type: 'userMessage', text: 'do not echo' }),
    item({ type: 'agentMessage', text: 'Studio title: Fix label' }),
    item({
      type: 'commandExecution',
      command: 'git push',
      exitCode: 1,
      aggregatedOutput: 'failed',
    }),
    item({
      type: 'mcpToolCall',
      tool: 'publish',
      result: { structuredContent: { id: 'site' } },
    }),
    done,
  )
  assert.deepEqual(await closed, [0])
  assert.deepEqual(events.map((e) => e.item).filter(Boolean), [
    { type: 'agent_message', text: 'Studio title: Fix label' },
    {
      type: 'command_execution',
      command: 'git push',
      exit_code: 1,
      aggregated_output: 'failed',
    },
    {
      type: 'mcp_tool_call',
      tool: 'publish',
      result: { structuredContent: { id: 'site' } },
    },
  ])
})

test('A rejected turn never becomes steerable', async () => {
  const { send, initialize, events, closed, job } = fixture()
  const { turn } = await initialize()
  send({ id: turn.id, error: { message: 'private' } })
  assert.deepEqual(await closed, [1])
  assert.equal(job.canSteer, false)
  assert.deepEqual(events.at(-1), { type: 'turn.failed' })
})
