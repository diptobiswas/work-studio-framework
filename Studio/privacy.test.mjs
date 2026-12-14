import test from 'node:test'
import { repositories } from './github.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { activitySnapshot } from './requests/codex-activity.mjs'
import { toolEnvironment, contextFor } from './orders.mjs'
import { readIcon, readMetadata } from './local-files.mjs'

test('Only Studio jobs and registered workspaces contribute to the activity panel', () => {
  const activity = activitySnapshot(
    () => [
      { thread: 'a', root: 'one', title: 'Selected', at: 1 },
      { thread: 'b', root: 'other', title: 'Unrelated', at: 2 },
      { thread: 'c', root: 'one/other', title: 'Separate workspace', at: 3 },
      { thread: 'd', title: 'Started in Studio', at: 4 },
    ],
    [{ thread: 'd', id: 'kitchen', project: 'KITCHEN', state: 'working' }],
    () => new Map([['one', { id: 'example', name: 'Selected' }]]),
  )
  assert.equal(activity.connected, true)
  assert.deepEqual(activity.threads.map(t => t.thread), ['d', 'a'])
  assert.deepEqual(activity.threads.map(t => t.id), ['kitchen', 'example'])
  assert(activity.threads.every(t => !Object.hasOwn(t, 'root')))
})

test('Tool subprocesses receive only the settings they need', () => {
  const sample = { PATH: 'bin', CODEX_HOME: 'profile', UNRELATED: 'private', NODE_OPTIONS: 'extra' }
  assert.deepEqual(toolEnvironment(sample), { PATH: 'bin' })
  assert.deepEqual(toolEnvironment(sample, true), { PATH: 'bin', CODEX_HOME: 'profile' })
})

test('The design request is routed to the local Mirage source', () => {
  const request = {
    world: 'mirage', object: 'office', key: crypto.randomUUID(), id: 'kitchen',
    name: 'KITCHEN', version: 'Mirage', build: 'design', request: 'Review the layout',
  }
  const context = contextFor(request)
  assert(context.kitchen)
  assert(context.prompt.includes('kitchen/rooms/kitchen/README.md'))
  assert.throws(() => contextFor({ ...request, name: 'Stale' }), /Unknown project/)
  assert.throws(() => contextFor({ ...request, id: '../other' }), /Unknown project/)
  assert(context.root.endsWith('/sites/studio-brain'))
  assert.throws(() => contextFor({ ...request, id: 'unregistered' }), /Unknown project/)
})

test('Project art and metadata must remain regular local files', t => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'studio-files-')))
  t.after(() => rmSync(folder, { force: true, recursive: true }))
  const project = join(folder, 'project.json')
  writeFileSync(project, '{}')
  assert.equal(readMetadata(project), '{}')
  const link = join(folder, 'linked.png')
  symlinkSync(project, link)
  assert.equal(readIcon(link), null)
  assert.throws(() => readMetadata(link))
  const file = join(folder, 'icon.png')
  writeFileSync(file, 'unavailable')
  assert.equal(readIcon(file), null)
  assert(readIcon(realpathSync(new URL('public/blueprint.png', import.meta.url))))
})

test('GitHub setup only accepts bounded lists of public repository addresses', () => {
  assert.deepEqual(repositories('Org/Web\nhttps://github.com/org/api.git\norg/web'), ['org/web', 'org/api'])
  for (const input of ['', 123, 'a/..', 'a/.git.git', '-a/b', 'a/b/c', 'https://token@github.com/a/b',
    'https://github.com.example.com/a/b', 'file:///tmp/repo', 'a/b?x', 'a/b\n'.repeat(11)]) {
    assert.equal(repositories(input), null)
  }
})
