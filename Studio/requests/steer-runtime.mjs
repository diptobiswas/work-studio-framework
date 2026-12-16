// One local app-server owns a single turn for the lifetime of a Mirage job.
// Keep the existing orders event contract and never publish raw RPC traffic.
import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { createInterface } from 'node:readline'
import { PassThrough } from 'node:stream'
import { isDeepStrictEqual } from 'node:util'
import { withHistory } from './continuity.mjs'

const input = (text, screenshot) => [
  { type: 'text', text, text_elements: [] },
  ...(screenshot ? [{ type: 'image', url: screenshot }] : []),
]

function activity(item) {
  switch (item?.type) {
    case 'agentMessage':
      return { type: 'agent_message', text: item.text }
    case 'commandExecution':
      return {
        type: 'command_execution',
        command: item.command,
        exit_code: item.exitCode,
        aggregated_output: item.aggregatedOutput,
      }
    case 'mcpToolCall':
      return {
        type: 'mcp_tool_call',
        tool: item.tool,
        status: item.status,
        result: { structuredContent: item.result?.structuredContent },
      }
    case 'fileChange':
      return { type: 'file_change' }
    case 'webSearch':
      return { type: 'web_search' }
    case 'plan':
      return { type: 'todo_list' }
  }
}

export function startSteerable({
  cli,
  env,
  root,
  prompt,
  history,
  screenshot,
  kitchen,
  effort = kitchen ? 'medium' : undefined,
  launch = spawn,
}) {
  const server = launch(cli, ['app-server', '--stdio'], {
    cwd: root,
    env,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  const job = new EventEmitter()
  job.stdout = new PassThrough()
  const pending = new Map()
  let threadId,
    turnId,
    closed = false,
    sequence = 0

  function send(packet) {
    server.stdin.write(JSON.stringify(packet) + '\n')
  }
  function publish(event) {
    job.stdout.write(JSON.stringify(event) + '\n')
  }
  function finish(ok = false) {
    if (closed) return
    closed = true
    for (const reject of pending.values()) reject()
    publish({ type: ok ? 'turn.completed' : 'turn.failed' })
    job.stdout.end()
    job.emit('close', ok ? 0 : 1)
    server.stdin.end()
    // Allow the final rollout to flush on EOF, then reap a stuck server.
    if (server.exitCode == null && server.signalCode == null) {
      const timer = setTimeout(() => server.kill(), 5000)
      timer.unref()
      server.once('exit', () => clearTimeout(timer))
    }
  }
  function request(method, params, timeout = 90000) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(Error('This turn has ended.'))
      const id = ++sequence
      const timer = setTimeout(
        () => settle(),
        method === 'turn/steer' ? 10000 : timeout,
      )
      function settle(reply) {
        clearTimeout(timer)
        pending.delete(id)
        if (!reply)
          reject(Error('Codex did not confirm delivery. Check the thread.'))
        else if (reply.error) reject(Error('Codex could not steer this turn.'))
        else resolve(reply.result)
      }
      pending.set(id, settle)
      send({ id, method, params })
    })
  }

  async function branch(params, { threadId, lastTurnId }) {
    // A fork can inherit the parent's last permissions. Resolve what a fresh
    // launch would get in this directory without creating a saved conversation
    // or running a model turn. Never run work under a different policy.
    const current = await request('thread/start', { ...params, ephemeral: true }, 10000)
    if (!current?.thread?.ephemeral || !current.sandbox || !current.approvalPolicy) return
    const { data } = await request('thread/turns/list', {
      threadId, limit: 1, sortDirection: 'desc', itemsView: 'notLoaded',
    }, 5000)
    if (data[0]?.id !== lastTurnId || data[0].status !== 'completed') return
    const result = await request('thread/fork', {
      ...params, threadId, lastTurnId, excludeTurns: true,
      approvalPolicy: current.approvalPolicy, approvalsReviewer: current.approvalsReviewer,
      model: current.model, modelProvider: current.modelProvider,
    }, 15000)
    const t = result.thread
    if (!t?.id || t.id === threadId || t.forkedFromId !== threadId || t.ephemeral ||
        t.cwd !== root || result.cwd !== root || t.status?.type !== 'idle') return
    for (const key of ['approvalPolicy', 'approvalsReviewer', 'sandbox', 'modelProvider', 'model'])
      if (!isDeepStrictEqual(result[key], current[key])) return
    return result
  }

  Object.defineProperty(job, 'canSteer', { get: () => !closed && !!turnId })
  job.steer = async (thread, message, image) => {
    if (!job.canSteer || thread !== threadId)
      throw Error('This turn is no longer available.')
    const result = await request('turn/steer', {
      threadId,
      expectedTurnId: turnId,
      input: input(message, image),
    })
    if (result?.turnId !== turnId)
      throw Error('Codex did not confirm delivery to this turn.')
  }

  async function start() {
    await request('initialize', {
      clientInfo: { name: 'mirage', title: 'Mirage', version: '1.0.0' },
      capabilities: null,
    })
    send({ method: 'initialized' })
    const params = { cwd: root, sandbox: 'workspace-write' }
    // Only thread preparation can fall back. Once turn/start is sent, even
    // a lost acknowledgement could mean work is running. Never send twice.
    const fork = history?.fork && await branch(params, history.fork).catch(() => null)
    const result = fork || await request('thread/start', params)
    threadId = result.thread.id
    if (!threadId) throw Error('Missing thread')
    publish({ type: 'thread.started', thread_id: threadId, ...(fork && { forked: true }) })
    const { turn } = await request('turn/start', {
      threadId,
      input: input(withHistory(prompt, history?.notes, !!fork), screenshot),
      ...(effort && { effort }),
    })
    if (!turn.id) throw Error('Missing turn')
    turnId = turn.id
    publish({ type: 'turn.started', thread_id: threadId, turn_id: turnId })
  }

  async function listen() {
    for await (const line of createInterface({ input: server.stdout })) {
      if (closed) continue
      const { id, method, params, ...response } = JSON.parse(line)
      if (id != null) {
        if (method) {
          // This headless client cannot answer approval or sign-in prompts.
          send({ id, error: { code: -32601, message: 'Unsupported request' } })
        } else pending.get(id)?.(response)
        continue
      }
      if (!threadId || params?.threadId !== threadId) continue
      if (method === 'turn/completed' && params.turn.id === turnId) {
        finish(params.turn.status === 'completed')
      } else if (
        turnId &&
        params.turnId === turnId &&
        (method === 'item/started' || method === 'item/completed')
      ) {
        const item = activity(params.item)
        if (item) publish({ type: method.replace('/', '.'), item })
      }
    }
    finish()
  }
  server.on('error', () => finish())
  server.stdin.on('error', () => finish())
  listen().catch(() => finish())
  start().catch(() => finish())
  return job
}
