import { constants, closeSync, fstatSync, openSync, readFileSync, realpathSync } from 'node:fs'
import { sep } from 'node:path'

// Callers store canonical paths. Check them again when an icon is requested,
// since the workspace can change between inventory and display.
function readLocal(path, limit) {
  if (realpathSync(path) !== path) throw Error('Local file changed')
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const file = fstatSync(fd)
    if (!file.isFile() || file.size > limit) throw Error('Unsupported local file')
    return readFileSync(fd)
  } finally {
    closeSync(fd)
  }
}

export function readMetadata(path) {
  return readLocal(path, 2 * 1024 * 1024).toString('utf8')
}

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
export function readIcon(path) {
  if (!path?.endsWith('.png')) return null
  try {
    const bytes = readLocal(path, 8 * 1024 * 1024)
    if (bytes.subarray(0, png.length).equals(png)) return bytes
  } catch { /* A missing icon falls back to the dashboard glyph. */ }
  return null
}

// A previously selected project must still point to the same directory.
export function registeredRoot(path) {
  if (!path.startsWith(sep) || realpathSync(path) !== path) throw Error('Project folder changed')
  return path
}
