import { randomUUID } from 'node:crypto'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Replace only this Node service. Keep the browser open.
// No arguments, executable or environment come from a browser request.
const entry = fileURLToPath(new URL('../server.mjs', import.meta.url))
const sources = ['../server.mjs', '../orders.mjs', './steer-runtime.mjs',
  './restart.mjs', './continuity.mjs', '../github.mjs', '../workspace.mjs', '../windpost.mjs', './codex-activity.mjs', '../local-files.mjs', '../apps/web-project.mjs',
  '../apps/native-project.mjs', '../mirage-rooms.mjs']
  .map(path => new URL(path, import.meta.url))
const stamp = () => sources.map(file => statSync(file, { throwIfNoEntry: false })?.mtimeMs).join(',')
const loaded = stamp()

export function replaceStudio() {
  process.execve(process.execPath, [process.execPath, entry], process.env)
}

export function restartControl(busy, replace = replaceStudio) {
  const id = randomUUID()
  let queued = false

  // Only work owned by this process can be interrupted by execve.
  // Desktop conversations and their SQLite activity index are independent.
  function attempt() {
    if (busy()) {
      setTimeout(attempt, 500)
      return
    }
    queued = false
    try { replace() } catch { console.error('Studio could not restart.') }
  }

  return {
    status: () => ({
      id, queued, busy: busy(),
      update: loaded !== stamp(),
    }),
    request(session) {
      if (session !== id) return false
      if (!queued) {
        queued = true
        setTimeout(attempt, 400)
      }
      return true
    },
  }
}
