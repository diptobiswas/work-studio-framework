import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, realpath, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const git = (...args) => promisify(execFile)('/usr/bin/git', [
  '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.allow=never',
  '-c', 'protocol.https.allow=always', '-c', 'http.followRedirects=false',
  ...args,
], {
  env: { PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0' },
  timeout: 120000,
})

export function repositories(input) {
  if (typeof input !== 'string') return null
  const lines = input.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  if (!lines.length || lines.length > 10) return null
  const names = new Set()
  for (const line of lines) {
    const name = line.replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/i, '')
    if (!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(name) || /\/(?:\.+|\.git)$/i.test(name)) return null
    names.add(name.toLowerCase())
  }
  return [...names]
}

async function directory(path) {
  try { await mkdir(path, { mode: 0o700 }) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  if (!(await lstat(path)).isDirectory()) throw Error()
}

export async function githubSources(input, base = join(homedir(), 'Work Studio Sources')) {
  const names = repositories(input)
  if (!names) return { error: 'Enter up to 10 GitHub repositories, one owner/repo or https://github.com/owner/repo per line.' }
  const paths = []
  for (const name of names) {
    const [owner, repo] = name.split('/')
    const parent = join(base, owner)
    const target = join(parent, repo)
    const url = 'https://github.com/' + name + '.git'
    try {
      await directory(base)
      await directory(parent)
      const existing = await lstat(target).catch(e => { if (e.code !== 'ENOENT') throw e })
      if (existing) {
        if (!existing.isDirectory() || !(await lstat(join(target, '.git'))).isDirectory()) throw Error()
        const { stdout } = await git('-C', target, 'config', '--local', '--get', 'remote.origin.url')
        if (stdout.trim() !== url) throw Error()
      } else {
        const temp = await mkdtemp(join(parent, '.import-'))
        try {
          await git('clone', '--depth=1', '--no-tags', '--no-recurse-submodules', '--template=', '--', url, temp)
          await git('-C', temp, 'remote', 'set-url', '--push', 'origin', 'DISABLED')
          await rename(temp, target)
        } catch (error) {
          await rm(temp, { recursive: true, force: true })
          throw error
        }
      }
      paths.push(await realpath(target))
    } catch {
      return { error: 'Couldn’t open ' + name + '. Check the public repository and your connection, or select a local checkout instead.' }
    }
  }
  return { paths }
}
