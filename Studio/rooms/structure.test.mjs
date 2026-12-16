import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { roomRegistry } from '../mirage-rooms.mjs'
import { wings, home, registerProjects, inside, legal, floor } from '../../sites/studio-brain/kitchen/src/layout.js'

const site = fileURLToPath(new URL('../../sites/studio-brain/', import.meta.url))
const rooms = join(site, 'kitchen/rooms')
const registry = roomRegistry(() => readFileSync(join(rooms, 'directory.json'), 'utf8'))
assert.equal(home.id, 'kitchen')
assert.deepEqual(wings.filter(r => r.pavilion), [home])
assert.deepEqual(registry.list(), wings.map(({ id, name }) => ({ id, name })))
for (const room of wings) {
  assert.ok(room.label)
  assert.ok(statSync(join(rooms, room.id, 'assets', room.mark)).isFile())
}
registerProjects([{ id: home.id, name: 'Collision', platform: 'web' }])
assert.equal(home.name, 'KITCHEN')
const east = wings.length
const projects = Array.from({ length: 7 }, (_, i) => ({
  name: 'Sample ' + i, id: 'project' + i, platform: i === 1 ? 'web' : 'native',
}))
assert.ok(registerProjects(projects))
assert.equal(registerProjects(projects), false)
assert.ok(Math.abs(wings[east + 1].x - (3.95 + east * 9.4)) < 1e-6)
for (const room of wings.filter(r => r.platform === 'native')) {
  assert.equal(room.yaw, Math.PI / 2)
  assert.equal(inside(...room.at(0, -1)), room)
  for (let x = room.x - 2; x <= room.bridge.right; x += .1) {
    assert.ok(legal(x, room.z))
    assert.equal(floor(x, room.z), 0)
  }
  if (room.bridge.extension) for (let z = room.z; z <= room.z + 10.5; z += .1) {
    assert.ok(legal(room.bridge.right, z))
    assert.equal(floor(room.bridge.right, z), 0)
  }
}
const invalid = roomRegistry(() => JSON.stringify({ '../escape': 'Test' }))
assert.equal(invalid.list().length, 0)
execFileSync(process.execPath, ['kitchen/rooms/assets.mjs', '--check'], { cwd: site })
const common = {
  absWorkingDir: site, write: false, metafile: true, bundle: true,
  alias: { three: './factory/src/vendor/three.core.js' }, format: 'esm',
}
const { metafile, outputFiles } = buildSync({
  ...common, entryPoints: ['kitchen/src/main.js'], loader: { '.glsl': 'text' },
  minify: true, target: 'es2022',
})
assert.ok(readFileSync(join(site, 'public/kitchen/mirage.js')).equals(outputFiles[0].contents),
  'Stale bundle. Run sh sites/studio-brain/kitchen/build.sh')
const owner = path => /^kitchen\/rooms\/([^/]+)\//.exec(path)?.[1]
for (const [path, file] of Object.entries(metafile.inputs)) {
  assert.ok(!path.startsWith('../') && !path.endsWith('/relay.js'), 'Server import in ' + path)
  for (const dep of file.imports) {
    if (path.startsWith('kitchen/src/')) assert.ok(!owner(dep.path), 'Direct room import in ' + path)
    if (owner(path) && owner(dep.path)) assert.equal(owner(path), owner(dep.path), path)
  }
  if (/^kitchen\/src\/(engine\/|(?:annex|architecture|glazing|instruments|main|surface|upholstery)\.)/.test(path))
    assert.doesNotMatch(readFileSync(join(site, path), 'utf8'), /\.id\s*[!=]==?\s*['"]/, path)
}
for (const dir of readdirSync(rooms, { withFileTypes: true }).filter(d => d.isDirectory())) {
  const path = 'kitchen/rooms/' + dir.name
  assert.ok(metafile.inputs[path + '/index.js'], 'Unused room ' + path)
  const guide = readFileSync(join(site, path, 'README.md'), 'utf8')
  assert.ok(guide.includes('index.js'))
  for (const [, link] of guide.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g))
    if (!link.includes('://')) statSync(resolve(site, path, decodeURIComponent(link)))
}
const baker = buildSync({ ...common, entryPoints: ['kitchen/bake/export.mjs'], platform: 'node' })
assert.ok(!baker.metafile.inputs['kitchen/rooms/displays.js'])
console.log('Room identities, guides, artwork, imports, baker and browser bundle match.')
