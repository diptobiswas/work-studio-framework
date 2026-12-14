#!/usr/bin/env node
// Offline protocol fixture for the headless browser. No real requests or tools.
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

if (process.argv[2] === 'login') process.exit(0)
if (process.argv[2] !== 'app-server') process.exit(1)
const threadId = randomUUID(), turnId = randomUUID()
const send = packet => console.log(JSON.stringify(packet))
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line)
  if (method === 'initialize') send({ id, result: {} })
  if (method === 'thread/start') {
    if (params.sandbox !== 'workspace-write' || params.cwd !== process.cwd()) process.exit(1)
    send({ id, result: { thread: { id: threadId } } })
  }
  if (method === 'turn/start') {
    if (params.threadId !== threadId) process.exit(1)
    if (params.input[0].text.includes('Check the sample project') &&
        (params.effort !== 'high' || params.input[1]?.type !== 'image')) process.exit(1)
    send({ id, result: { turn: { id: turnId, status: 'inProgress' } } })
  }
  if (method === 'turn/steer') {
    if (params.threadId !== threadId || params.expectedTurnId !== turnId) process.exit(1)
    const message = params.input[0].text
    if (message === 'Check the title too' && params.input[1]?.type !== 'image') process.exit(1)
    appendFileSync(join(process.env.CODEX_HOME, 'receipts'), threadId + ' ' + message + '\n')
    send({ id, result: { turnId } })
    if (message === 'Finish the check') {
      send({ method: 'item/completed', params: {
        threadId, turnId, item: { type: 'agentMessage', text: 'Studio delivery: unchanged' },
      } })
      send({ method: 'turn/completed', params: { threadId, turn: { id: turnId, status: 'completed' } } })
    }
  }
}
