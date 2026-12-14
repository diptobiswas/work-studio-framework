import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'

const here = new URL('.', import.meta.url)
const site = new URL('../sites/studio-brain/', here)
const directory = 'kitchen/rooms/directory.json'
const git = new URL('../.git/', here)

// A cheap change hint for the normal checkout. Git remains authoritative.
// Packed refs and worktrees simply use the timed refresh.
function headHint() {
  try {
    if (readFileSync(new URL('HEAD', git), 'utf8').trim() === 'ref: refs/heads/main')
      return readFileSync(new URL('refs/heads/main', git), 'utf8').trim()
  } catch {}
}

function show(cwd, object) {
  return execFileSync('/usr/bin/git', ['show', object], {
    cwd: fileURLToPath(cwd),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}

// The public framework is one checkout. A ZIP has no Git metadata.
function committedRooms() {
  if (existsSync(new URL('../.git', here)))
    return show(here, 'HEAD:sites/studio-brain/' + directory)
  return readFileSync(new URL(directory, site), 'utf8')
}

// Refresh even when there are no sends. Waiting clients cannot submit a
// request to trigger discovery. Recheck against Git on the actual launch.
export function roomRegistry(read = committedRooms, now = Date.now) {
  let names = new Map()
  let nextRead = 0
  let previous
  function refresh(force = false) {
    nextRead = now() + 2500
    const head = read === committedRooms && headHint()
    if (!force && head && head === previous) return
    try {
      const data = JSON.parse(read())
      if (!data || typeof data !== 'object' || Array.isArray(data)) return
      const entries = Object.entries(data)
      if (entries.length > 150) return
      for (const [id, name] of entries) {
        // Keep the 24-digit hexadecimal namespace reserved for apps.
        if (!/^[a-z][a-z0-9-]{0,63}$/.test(id) || /^[a-f0-9]{24}$/.test(id))
          throw Error('Invalid world ID')
        if (typeof name !== 'string' || name.length > 180 || !name.trim() || /[\x00-\x1f\x7f]/.test(name))
          throw Error('Invalid world name')
      }
      names = new Map(entries)
      previous = head
    } catch {
      // Keep the last good registry during a Git failure or invalid update.
    }
  }
  refresh()
  return {
    name(id) {
      refresh(true)
      return names.get(id)
    },
    ids: () => names.keys(),
    list() {
      if (now() >= nextRead) refresh()
      return Array.from(names, ([id, name]) => ({ id, name }))
    },
  }
}

export const worldRooms = roomRegistry()
