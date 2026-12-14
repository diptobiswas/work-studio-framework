// Local folders registered through setup are the only web targets. Never
// execute a package script, follow a link out of the folder or ping a URL.
import { createHash } from 'node:crypto'
import { readMetadata, registeredRoot } from '../local-files.mjs'
import { realpathSync, statSync } from 'node:fs'
import { join, basename, sep } from 'node:path'

export function webProject(path, icons) {
  const root = registeredRoot(path)
  function file(relative) {
    try {
      const resolved = realpathSync(join(root, relative))
      return resolved.startsWith(root + sep) && statSync(resolved).isFile()
        ? resolved
        : null
    } catch {
      return null
    }
  }
  const manifest = file('package.json')
  const pkg = manifest ? JSON.parse(readMetadata(manifest)) : {}
  const staticEntry = file('index.html') || file('public/index.html')
  if (!manifest && !staticEntry) throw Error('Missing web project')
  const name = String(pkg.displayName || pkg.name || basename(root))
    .trim()
    .slice(0, 80)
  if (!name || /[\r\n]/.test(name)) throw Error('Invalid project name')
  const id =
    'web.' + createHash('sha256').update(root).digest('hex').slice(0, 24)
  const version = String(pkg.version || '').slice(0, 48)
  const output = [
    'dist/index.html',
    'build/index.html',
    'out/index.html',
    '.next/BUILD_ID',
    '.output/server/index.mjs',
  ]
    .map(file)
    .find(Boolean)
  const build = output
    ? 'Local build'
    : staticEntry && !pkg.scripts?.build
      ? 'Static site'
      : 'Source only'
  const image = [
    'public/apple-touch-icon.png',
    'public/icon.png',
    'public/favicon.png',
    'app/icon.png',
    'icon.png',
    'favicon.png',
  ]
    .map(file)
    .find(Boolean)
  const icon = image ? '/art/' + id + '.png' : null
  if (icon) icons?.set(icon, image)
  return {
    root,
    name,
    id,
    version,
    build,
    platform: 'web',
    target: 'Web',
    project: name,
    icon,
  }
}
