// Copy only explicitly approved runtime exports to the existing flat URLs.
// Masters, tests and local studies must never be swept into the served tree.
import { readFileSync, writeFileSync } from 'node:fs'
import { worlds } from './worlds.js'

const marks = [
  ...worlds.map(({ id, mark }) => {
    // Preserve the original URL. New rooms get a reserved filename prefix.
    const expected = id === 'kitchen' ? 'mark-base' : 'room-' + id
    if (mark !== './' + expected + '.webp') throw Error('Invalid entrance mark for ' + id)
    return [id, expected]
  }),
  ['web', 'mark-web'],
]
const used = new Set()
const copies = marks.map(([room, key]) => {
  if (!/^[a-z][a-z0-9-]*$/.test(room) || used.has(key))
    throw Error('Invalid or duplicate room export ' + key)
  used.add(key)
  const file = key + '.webp'
  const source = new URL('./' + room + '/assets/' + file, import.meta.url)
  const output = new URL('../../public/kitchen/' + file, import.meta.url)
  return { output, file, bytes: readFileSync(source) }
})
// The Mac reads this data-only export from the local release. Keep
// every routing identity tied to the same definition used in the scene.
copies.push({
  output: new URL('directory.json', import.meta.url),
  file: 'room directory',
  bytes: Buffer.from(JSON.stringify(Object.fromEntries(worlds.map(({ id, name }) => [id, name])), null, 2) + '\n'),
})

for (const { output, file, bytes } of copies) {
  if (process.argv.includes('--check')) {
    if (!bytes.equals(readFileSync(output)))
      throw Error('Stale ' + file + '. Run sh kitchen/build.sh.')
  } else writeFileSync(output, bytes)
}
