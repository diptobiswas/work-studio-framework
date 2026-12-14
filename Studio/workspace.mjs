import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { webProject } from './apps/web-project.mjs'

export const canBrowse = process.platform === 'darwin'
export async function chooseFolder() {
  try {
    const { stdout } = await promisify(execFile)('/usr/bin/osascript', [
      '-e', 'POSIX path of (choose folder with prompt "Choose your workspace folder")',
    ], { timeout: 120000 })
    return { path: stdout.trimEnd().replace(/\/$/, '') || '/' }
  } catch (error) {
    if (error.stderr?.includes('(-128)')) return { path: null }
    return { error: 'Couldn’t open the folder picker. Paste a folder path instead.' }
  }
}

export function folderProject(root) {
  if (realpathSync(root) !== root || !statSync(root).isDirectory()) throw Error()
  const id = 'folder.' + createHash('sha256').update(root).digest('hex').slice(0, 24)
  return { root, id, name: basename(root), platform: 'folder' }
}

const skip = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', 'DerivedData', 'Pods', 'venv'])
const markers = ['.git', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'Package.swift', 'pom.xml']
const token = app => createHash('sha256').update(JSON.stringify([app.root, app.id])).digest('hex').slice(0, 24)

// Only inspect the chosen directory and direct, non-symlink children.
// Preview and confirmation both use the same discovery rules.
export function discover(path, registry, nativeProject, includeChildren = true) {
  const input = path.trim().replace(/^~\//, homedir() + '/')
  if (!input.startsWith('/')) return { error: 'Enter a full path starting with / or ~/.' }
  const root = realpathSync(resolve(input.replace(/\/(?:project\.yml|package\.json|index\.html)$/, '')))
  if (root === '/' || root === realpathSync(homedir())) return { error: 'Choose a more specific folder inside your workspace.' }
  const entries = includeChildren ? readdirSync(root, { withFileTypes: true }) : []
  function identify(dir) {
    if (lstatSync(join(dir, 'project.yml'), { throwIfNoEntry: false })?.isFile()) {
      try { return nativeProject(dir, null) } catch {}
    }
    try { return webProject(dir) } catch {}
    if (markers.some(name => lstatSync(join(dir, name), { throwIfNoEntry: false }))) return folderProject(dir)
  }
  const primary = identify(root)
  const projects = primary ? [primary] : []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || skip.has(entry.name)) continue
    // A web root may use public/index.html as its own entry point.
    if (primary?.platform === 'web' && entry.name === 'public') continue
    try {
      const child = identify(join(root, entry.name))
      if (child) projects.push(child)
    } catch { /* An unreadable neighbor is outside the selection. */ }
  }
  if (!projects.length) projects.push(folderProject(root))
  const known = new Set([...registry.paths, ...(registry.web || []), ...(registry.folders || [])])
  const nativeIds = new Set()
  for (const dir of registry.paths) {
    try { nativeIds.add(nativeProject(dir, null).id) } catch {}
  }
  return {
    root,
    projects: projects.map(app => ({
      key: token(app), root: app.root, id: app.id, name: app.name,
      platform: app.platform || 'ios', existing: known.has(app.root) || nativeIds.has(app.id),
    })),
  }
}

export function register(registry, preview, selected) {
  if (!Array.isArray(selected) || !selected.length) return 'Select at least one project.'
  const keys = new Set(selected)
  const chosen = preview.projects.filter(p => !p.existing && keys.has(p.key))
  if (chosen.length !== selected.length) return 'The project list changed. Go back and review this folder again.'
  if (new Set(chosen.map(p => p.id)).size !== chosen.length) {
    return 'Choose one copy of each app with the same bundle ID.'
  }
  for (const project of chosen) {
    const group = { web: 'web', folder: 'folders', ios: 'paths' }[project.platform]
    registry[group] ??= []
    registry[group].push(project.root)
  }
}

// A GitHub selection names exact repositories. Do not add nested packages.
export function discoverRepositories(paths, registry, nativeProject) {
  if (!paths.length || paths.length > 10) return { error: 'Choose 1–10 repositories.' }
  const projects = []
  for (const path of paths) {
    const preview = discover(path, registry, nativeProject, false)
    if (preview.error) return preview
    projects.push(...preview.projects)
  }
  return { root: 'GitHub', paths, projects }
}
