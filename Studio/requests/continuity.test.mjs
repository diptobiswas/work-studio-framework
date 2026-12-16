// Synthetic receipts and metadata. No desktop history, model or network.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { continuity, handoff, verifiedTurns, withHistory } from './continuity.mjs'

const now = Date.now()
const hour = 3600000
const root = '/studio'
const body = { id: 'kitchen', name: 'KITCHEN', request: 'Make it larger' }
function receipt(title, extras) {
  return {
    key: randomUUID(),
    id: body.id,
    project: body.name,
    title,
    thread: randomUUID(),
    at: now - hour,
    ended: now - 1000,
    state: 'finished',
    launch: { scope: 'world', turn: randomUUID(), depth: 0 },
    ...extras,
  }
}
function plan(jobs, request = body.request, extra) {
  return continuity({
    jobs,
    body: { ...body, request },
    context: { root },
    scope: 'world',
    now,
    verify: (rows) => new Map(rows.map((j) => [j.key, j.launch?.turn || 'legacy'])),
    ...extra,
  })
}

test('A follow-up branches from the most recently submitted finish, even after a parallel run ends later', () => {
  const older = receipt('Adjust copper pendant', { ended: now })
  const newer = receipt('Reposition handrail')
  newer.launch.note = 'Kept the entrance clear. Check portrait mode.'
  const jobs = [older, newer, receipt('Move doors', { state: 'working' })]
  assert.deepEqual(plan(jobs).fork, {
    threadId: newer.thread,
    lastTurnId: newer.launch.turn,
    depth: 1,
  })
  assert.equal(plan(jobs, 'Try another copper finish').fork.threadId, older.thread)
  assert.equal(plan(jobs, 'pendant').fork.threadId, older.thread)
  assert.equal(plan(jobs, 'Improve entrance spacing').fork.threadId, newer.thread)
  assert.equal(plan(jobs, 'Add weather effects').fork, undefined)
  assert.equal(plan(jobs, 'Add a bell that rings when I tap it').fork, undefined)
  const text = withHistory('Current task\nNew constraints', plan(jobs).notes, false)
  assert.match(
    text,
    /^Current task\n.*historical evidence.*\n.*\n.*entrance clear.*\nNew constraints$/,
  )
  assert.doesNotMatch(text, /Move doors/)
})

test('A fresh boundary, age, isolated target and failed jobs prevent history bleed', () => {
  const first = receipt('Earlier task')
  const fresh = receipt('Reset context')
  fresh.launch.fresh = true
  const rows = [
    first,
    fresh,
    receipt('Other ID', { id: 'gallery' }),
    receipt('Other name', { project: 'renamed' }),
    receipt('Other', { launch: { scope: 'other' } }),
    receipt('Stopped', { state: 'failed' }),
    receipt('Lost', { state: 'unknown' }),
    receipt('Stale', { at: now - hour * 24 * 8 }),
  ]
  assert.deepEqual(
    plan(rows).notes.map((n) => n.title),
    [fresh.title],
  )
  fresh.state = 'working'
  assert.deepEqual(plan(rows), {})
  assert.deepEqual(
    plan([first], undefined, {
      verify: () => {
        throw Error('busy')
      },
    }),
    {},
  )
  assert.deepEqual(
    plan([receipt('Ambiguous', { launch: undefined })], undefined, { scope: 'native' }),
    {},
  )
  const old = receipt('Repair entrance', { at: now - 5 * hour, ended: now - 4 * hour })
  assert.equal(plan([old]).fork, undefined)
  assert.equal(plan([old], 'Change entrance').fork.threadId, old.thread)
  assert.equal(
    plan([old, first], undefined, {
      verify: () => new Map([[old.key, old.launch.turn]]),
    }).fork,
    undefined,
  )
})

test('History stays bounded and the journal accepts only explicit short handoffs', () => {
  const rows = Array.from({ length: 18 }, (_, i) => receipt('Item ' + i))
  rows.at(-1).launch.depth = 3
  const result = plan(rows)
  assert.equal(result.fork, undefined)
  assert.deepEqual(
    result.notes.map((n) => n.title),
    ['Item 17', 'Item 16', 'Item 15'],
  )
  const request = 'Sensitive original prompt'
  const note = 'Left two panes. Mobile layout still needs a check.'
  assert.equal(
    handoff('Other text\nStudio handoff: ' + note + '\nStudio delivery: local', request),
    note,
  )
  for (const value of [
    request,
    'https://example.org',
    'secret value',
    'token value',
    '/tmp/path',
    'abc'.repeat(100),
    'diary.txt',
    'key 123456',
  ]) {
    assert.equal(handoff('Studio handoff: ' + value, request), undefined)
  }
  assert.equal(handoff('An entire answer', request), undefined)
})

test('Only an unarchived Mac launch under the checked root with its exact completed turn qualifies', () => {
  const home = mkdtempSync(join(tmpdir(), 'studio-history-'))
  const state = new DatabaseSync(join(home, 'state_5.sqlite'))
  const history = new DatabaseSync(join(home, 'thread_history_1.sqlite'))
  try {
    state.exec('CREATE TABLE threads(id PRIMARY KEY, cwd, originator, archived, thread_source)')
    history.exec(
      'CREATE TABLE thread_turns(thread_id, turn_id, status, started_at, completed_at, rollout_ordinal)',
    )
    const job = receipt('Verified turn')
    const id = job.thread
    const verify = () => verifiedTurns([job], root, home).get(job.key)
    const insert = (turn, n) =>
      history
        .prepare('INSERT INTO thread_turns VALUES(?,?,?,?,?,?)')
        .run(id, turn, 'completed', Math.floor(job.at / 1000), Math.floor(job.ended / 1000), n)
    state.prepare('INSERT INTO threads VALUES(?,?,?,?,?)').run(id, root, 'mirage', 0, null)
    insert(job.launch.turn, 1)
    assert.equal(verify(), job.launch.turn)
    assert.equal(verifiedTurns([job], '/elsewhere', home).size, 0)
    const legacy = { ...job, launch: undefined }
    assert.equal(verifiedTurns([legacy], root, home).get(job.key), job.launch.turn)
    assert.equal(verifiedTurns([{ ...legacy, at: job.at - hour }], root, home).size, 0)
    insert(randomUUID(), 0)
    assert.equal(verifiedTurns([legacy], root, home).size, 0)
    assert.equal(verify(), job.launch.turn)
    for (const change of ["originator='desktop'", 'archived=1', "thread_source='subagent'"]) {
      state.exec('UPDATE threads SET ' + change)
      assert.equal(verify(), undefined)
      state.exec("UPDATE threads SET originator='mirage', archived=0, thread_source=NULL")
    }
    history.exec("UPDATE thread_turns SET status='inProgress' WHERE rollout_ordinal=1")
    assert.equal(verify(), undefined)
    history.exec("UPDATE thread_turns SET status='completed'")
    insert(randomUUID(), 2)
    assert.equal(verify(), undefined)
  } finally {
    state.close()
    history.close()
  }
})
