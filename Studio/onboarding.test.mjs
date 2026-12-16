import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = realpathSync(mkdtempSync(join(tmpdir(), 'studio-test-')))
const registry = join(base, 'registry.json')
const work = join(base, 'Workspace')
const project = (name, file, content = '') => {
  const dir = join(work, name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, file), content)
  return dir
}
const web = project('Notebook', 'package.json', JSON.stringify({
  displayName: 'Notebook', version: '1.2.3', scripts: { build: 'touch SHOULD_NOT_EXIST' },
}))
const site = project('Portfolio', 'index.html')
const ios = project('Fieldwork', 'project.yml', `name: Fieldwork
targets:
  Fieldwork:
    type: application
    platform: iOS
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: org.example.fieldwork
        CURRENT_PROJECT_VERSION: 14
        MARKETING_VERSION: 1.3
`)
project('Notebook/public', 'index.html')
project('node_modules', 'index.html')
project('.hidden', 'index.html')
project('Other/nested', 'index.html')
const notes = project('Writing', 'notes.txt')
symlinkSync(web, join(work, 'Link'), 'dir')
const free = createServer().listen(0, '127.0.0.1')
await once(free, 'listening')
const port = free.address().port
free.close()
const url = 'http://127.0.0.1:' + port
// Isolate both the executable search path and the activity database.
const bin = join(base, 'bin')
mkdirSync(bin)
symlinkSync(process.execPath, join(bin, 'node'))
copyFileSync(new URL('fixtures/codex.mjs', import.meta.url), join(bin, 'codex'))
chmodSync(join(bin, 'codex'), 0o700)
// No desktop index. Only active Studio jobs should delay the restart.
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('.', import.meta.url),
  env: { HOME: base, CODEX_HOME: base, PATH: bin, STUDIO_DATA: registry, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
async function verify() {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Studio did not start') })])
  if (process.argv.includes('--frames')) {
    const { compareFrames } = await import('./mirage-frames.mjs')
    return compareFrames(url + '/kitchen/')
  }
  browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1300, height: 860 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(9000)
  const errors = []
  page.on('response', response => {
    if (response.url().startsWith(url + '/kitchen/') && !response.ok()) errors.push(response.url())
  })
  page.on('pageerror', e => { console.error(e); errors.push(e.message) })
  const button = name => page.getByRole('button', { name, exact: true })
  const click = name => button(name).click()
  const shot = async name => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Overflow on ' + name)
    if (process.env.STUDIO_SHOTS) await page.screenshot({ path: join(process.env.STUDIO_SHOTS, name + '.png'), fullPage: true })
  }
  const phone = () => page.setViewportSize({ width: 375, height: 812 })
  const desktop = () => page.setViewportSize({ width: 1300, height: 860 })
  const folder = page.getByLabel('Workspace folder', { exact: true })
  const world = page.frameLocator('iframe')
  const ready = () => world.locator('body.ready').waitFor({ state: 'attached', timeout: 25000 })
  const initial = await page.goto(url)
  assert.equal(initial.headers()['cross-origin-resource-policy'], 'same-origin')
  assert.equal(initial.headers()['x-frame-options'], 'DENY')
  await folder.waitFor()
  const mark = page.locator('header .studio-mark')
  await mark.evaluate(img => img.decode())
  assert.equal(await mark.getAttribute('src'), '/blueprint.png')
  for (const rel of ['icon', 'apple-touch-icon'])
    assert.equal(await page.locator('link[rel="' + rel + '"]').getAttribute('href'), '/blueprint.png')
  await page.locator('.lounge img').evaluate(img => img.decode())
  await shot('setup')
  await phone()
  await shot('setup-phone')
  await click('GitHub')
  await shot('github-phone')
  const repositories = page.locator('#repositories')
  await repositories.fill('https://github.com.example/repo/name')
  await click('Clone & review')
  await page.getByRole('alert').getByText(/owner\/repo/).waitFor()
  await click('Local folder')
  await folder.fill(join(work, 'Missing'))
  await click('Review projects')
  await page.getByRole('alert').waitFor()
  if (await button('Browse').count()) {
    // Exercise the control without opening a foreground folder chooser on the host.
    await page.route('**/api/browse', r => r.fulfill({ json: { path: work } }))
    await click('Browse')
    await page.waitForFunction(path => document.getElementById('workspace').value === path, work)
  } else await folder.fill(work)
  await desktop()
  await click('Explore Mirage')
  await ready()
  const rooms = () => world.locator('#places button:visible strong').allTextContents()
  const current = () => world.locator('body').evaluate(() => window.qa.player.room?.name)
  const checkWorld = async () => {
    const evidence = await world.locator('body').evaluate(() => ({
      rooms: window.qa.rooms.map(r => r.name), glError: window.qa.view.gl.getError(),
    }))
    assert.equal(evidence.glError, 0)
    return evidence.rooms
  }
  assert.deepEqual(await checkWorld(), ['KITCHEN'])
  // Isolate the instanced shoreline in both the direct and mirror views.
  // Repeating the pose at the same time must give exactly the same frame.
  const lake = await world.locator('body').evaluate(() => {
    const { gl, render } = qa.view
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const pose = [-2.73, 3, .39, -.246, 1.38]
    const sample = (time) => {
      render(time, pose)
      const bytes = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      return bytes
    }
    const first = sample(1.63)
    const repeat = sample(1.63)
    const later = sample(4.72)
    const original = gl.drawElementsInstanced
    try {
      gl.drawElementsInstanced = () => {}
      const empty = sample(1.63)
      const count = (bytes, from, to) => {
        let changed = 0
        const start = Math.floor(h * from) * 4 * w
        const end = Math.floor(h * to) * 4 * w
        for (let i = start; i < end; i += 4)
          if (Math.abs(bytes[i + 1] - first[i + 1]) > 12) changed++
        return changed
      }
      return {
        repeatable: first.every((v, i) => v === repeat[i]),
        shore: count(empty, 0.45, 0.81),
        reflection: count(empty, 0, 0.17),
        movement: count(later, 0.45, 0.81),
      }
    } finally {
      gl.drawElementsInstanced = original
      render(0, qa.player.pose)
    }
  })
  assert.ok(
    lake.repeatable &&
      lake.shore > 1000 &&
      lake.reflection > 200 &&
      lake.movement > 500,
    JSON.stringify(lake),
  )
  console.log('PASS moving shoreline, reflections and fixed-time replay', lake)
  await world.locator('#rooms').click()
  assert.deepEqual(await rooms(), ['KITCHEN'])
  await world.locator('#places').getByText('KITCHEN', { exact: true }).click()
  assert.equal(await current(), 'KITCHEN')
  await shot('kitchen')
  await world.locator('#write').click()
  await world.locator('#request').fill('Test design routing')
  await world.locator('#submitOrder:enabled').waitFor()
  await world.locator('#finishOrder').click()
  await world.locator('#rooms').click()
  await world.locator('#places').getByText('Step outside').click()
  assert.equal(await current(), undefined)
  await click('Back to setup')
  assert.equal(await folder.inputValue(), work)
  await click('Review projects')
  await button('Open dashboard').waitFor()
  await shot('review')
  const checks = page.getByRole('checkbox')
  assert.equal(await checks.count(), 3)
  await click('Back')
  await click('Review projects')
  await click('Clear all')
  assert(await button('Open dashboard').isDisabled())
  await click('Select all')
  await page.getByRole('checkbox', { name: /Portfolio/ }).press('Space')
  assert(!existsSync(registry))
  await phone()
  await shot('review-phone')
  await click('Open dashboard')
  await button('Inspect Notebook').waitFor()
  assert.deepEqual(JSON.parse(readFileSync(registry)), { paths: [ios], history: [], web: [web] })
  assert.equal(statSync(registry).mode & 0o777, 0o600)
  assert.equal(await button('Inspect Portfolio').count(), 0)
  await shot('grid-phone')
  await page.setViewportSize({ width: 320, height: 720 })
  await shot('grid-tiny')
  await desktop()
  await shot('grid')
  await click('Inspect Notebook')
  await page.getByText(web, { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await click('Customize with Codex')
  await page.getByText(/Use \$workspace-world/).waitFor()
  await shot('codex')
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.promptCopy = text } },
  }))
  await click('Copy prompt')
  await button('Copied').waitFor()
  const prompt = await page.evaluate(() => window.promptCopy)
  assert(prompt.includes('$workspace-world') && prompt.includes('Studio/projects.json') && !prompt.includes(work))
  await click('Close')
  const search = page.getByRole('searchbox')
  await search.fill('nothing matches')
  await click('Clear search')
  await click('Add projects')
  await folder.fill(work)
  await click('Review projects')
  await button('Open dashboard').waitFor()
  assert.equal(await page.locator('[role=checkbox]:disabled').count(), 2)
  await click('Back')
  await click('Cancel')
  await click('Add projects')
  await folder.fill(notes)
  await click('Review projects')
  await click('Open dashboard')
  await button('Inspect Writing').waitFor()
  await shot('grid-all')
  await click('Add projects')
  await folder.fill(notes)
  await click('Review projects')
  await click('Return to dashboard')
  await page.reload()
  await button('Inspect Writing').waitFor()
  await page.getByText('Mirage', { exact: true }).click()
  await ready()
  await world.locator('#rooms').click()
  await world.locator('#places').getByText('Notebook', { exact: true }).first().waitFor()
  assert.equal(await world.locator('#places').getByText('Portfolio', { exact: true }).count(), 0)
  assert.deepEqual(await rooms(), ['KITCHEN', 'Fieldwork', 'Notebook'])
  assert.deepEqual(await checkWorld(), ['KITCHEN', 'Fieldwork', 'Notebook'])
  await world.locator('#places').getByText('Notebook', { exact: true }).click()
  assert.equal(await current(), 'Notebook')
  await shot('notebook')
  // Steer from the HUD, then from Rooms. Both must address the original live turn.
  await world.locator('#write').click()
  const input = world.locator('#order textarea')
  await input.fill('Check the sample project')
  const attach = async () => {
    await input.focus()
    await page.keyboard.press('Meta')
    await page.keyboard.press('Meta')
    await world.locator('#screenshot img').waitFor()
    await world.locator('#screenshot img').evaluate(img => img.decode())
  }
  await attach()
  await world.locator('#screenshot').click()
  await world.locator('#screenshot').waitFor({ state: 'hidden' })
  await attach()
  await world.locator('#effort').selectOption('high')
  await shot('composer')
  const initialOrder = page.waitForRequest(req => req.method() === 'POST' && req.url() === url + '/windpost/orders')
  await input.press('Enter')
  await input.press('Enter')
  const order = (await initialOrder).postDataJSON()
  assert.equal(order.effort, 'high')
  assert.equal(order.request, 'Check the sample project')
  assert.match(order.screenshot, /^data:image\/jpeg;base64,/)
  assert(order.screenshot.length <= 96000)
  await world.locator('#finishOrder').click()
  const active = world.locator('#liveRows button')
  await active.waitFor()
  const thread = await active.getAttribute('data-key')
  await active.click()
  assert.equal(await world.locator('#sendLabel').innerText(), 'Steer')
  await input.fill('Check the title too')
  await attach()
  const followup = page.waitForRequest(req => req.url() === url + '/windpost/steer')
  await world.locator('#submitOrder').click()
  await world.getByText('Sent to this thread.', { exact: true }).waitFor()
  const reply = (await followup).postDataJSON()
  const repeat = data => page.request.post(url + '/windpost/steer', {
    headers: { origin: url, 'sec-fetch-site': 'same-origin', 'x-windpost': '1' }, data,
  })
  assert.match(reply.screenshot, /^data:image\/jpeg;base64,/)
  assert.equal(reply.thread, thread)
  assert.equal((await repeat({ ...reply, screenshot: undefined })).status(), 409)
  const submit = data => page.request.post(url + '/windpost/orders', {
    headers: { origin: url, 'sec-fetch-site': 'same-origin', 'x-windpost': '1' },
    data: { ...order, key: crypto.randomUUID(), ...data },
  })
  assert.equal((await submit({ effort: 'invalid' })).status(), 400)
  assert.equal((await submit({ screenshot: 'file:///private' })).status(), 400)
  assert.equal((await submit({ ...order, key: crypto.randomUUID(), request: '/fresh' })).status(), 400)
  assert.equal((await submit({ kind: 'restart', session: 'stale' })).status(), 409)
  assert.equal((await repeat(reply)).status(), 200)
  assert.equal((await repeat({ ...reply, message: 'Different' })).status(), 409)
  assert.equal((await repeat({ ...reply, thread: crypto.randomUUID() })).status(), 409)
  await world.locator('#finishOrder').click()
  await world.locator('#rooms').click()
  // Start a second job in a different room before steering the first one.
  await world.locator('#places').getByText('Fieldwork', { exact: true }).click()
  assert.equal(await current(), 'Fieldwork')
  await shot('fieldwork')
  await world.locator('#write').click()
  await input.fill('Check the sample app')
  await world.locator('#submitOrder').click()
  await world.locator('#finishOrder').click()
  await active.nth(1).waitFor()
  const sibling = (await active.evaluateAll(nodes => nodes.map(n => n.dataset.key))).find(k => k !== thread)
  assert(sibling)
  const original = world.locator('#liveRows button[data-key="' + thread + '"]')
  await world.locator('#rooms').click()
  await world.locator('#restartStudio').click()
  await world.locator('#restartStatus').filter({ hasText: 'Restart queued' }).waitFor()
  await world.locator('#threadRows button[data-key="' + thread + '"]').click()
  assert.match(await world.locator('#recipient').textContent(), /Notebook/)
  await input.fill('Finish the check')
  await world.locator('#submitOrder').click()
  await world.getByText('Sent to this thread.', { exact: true }).waitFor()
  await original.waitFor({ state: 'detached' })
  assert.equal((await repeat(reply)).status(), 409)
  await world.locator('#finishOrder').click()
  assert.equal(await active.getAttribute('data-key'), sibling)
  await active.click()
  assert.match(await world.locator('#recipient').textContent(), /Fieldwork/)
  await input.fill('Finish the check')
  await world.locator('#submitOrder').click()
  await world.getByText('Sent to this thread.', { exact: true }).waitFor()
  await active.waitFor({ state: 'detached' })
  assert.deepEqual(readFileSync(join(base, 'receipts'), 'utf8').trim().split('\n'), [
    thread + ' Check the title too', thread + ' Finish the check', sibling + ' Finish the check',
  ])
  await world.locator('#finishOrder').click()
  await world.locator('#restartLabel').filter({ hasText: 'Studio restarted' }).waitFor({ timeout: 15000 })
  const journal = readFileSync(join(base, '.studio', 'threads.jsonl'), 'utf8')
  assert(!journal.includes('Check the title too'))
  assert(!journal.includes('data:image'))
  assert(journal.includes('Finished · No changes reported'))
  await page.getByText('Grid', { exact: true }).click()
  await button('Inspect Notebook').waitFor()
  const api = (route, body, origin = url) => page.request.post(url + route, { headers: { origin }, data: body })
  assert.equal((await api('/api/preview', { path: work }, 'https://example.org')).status(), 404)
  const single = await (await api('/api/preview', { path: web })).json()
  assert.deepEqual(single.projects.map(p => p.root), [web])
  const result = await (await api('/api/preview', { path: work })).json()
  const selected = [result.projects.find(p => p.root === site).key]
  assert.equal((await api('/api', { path: notes, selected })).status(), 409)
  assert.equal((await api('/api', { path: work, selected })).status(), 200)
  assert.equal((await api('/api', { path: work, selected })).status(), 409)
  assert.deepEqual(JSON.parse(readFileSync(registry)), { paths: [ios], history: [], web: [web, site], folders: [notes] })
  assert(!existsSync(join(web, 'SHOULD_NOT_EXIST')))
  // Exercise the real GitHub review and registration flow using offline cached checkouts.
  assert.equal((await api('/api/github', { repositories: 'a/b' }, 'https://example.org')).status(), 404)
  for (const name of ['service', 'client']) {
    const root = join(base, 'sources', 'sample', name)
    mkdirSync(root, { recursive: true })
    const git = (...args) => execFileSync('/usr/bin/git', args, { cwd: root })
    git('init', '--quiet', '--template=', '-b', 'main')
    git('remote', 'add', 'origin', 'https://github.com/sample/' + name + '.git')
    mkdirSync(join(root, 'nested'))
    writeFileSync(join(root, 'nested/package.json'), '{}')
  }
  await click('Add projects')
  await click('GitHub')
  await repositories.fill('sample/service\nhttps://github.com/sample/client')
  await click('Clone & review')
  await button('Open dashboard').waitFor()
  assert.equal(await checks.count(), 2)
  await page.getByRole('checkbox', { name: /client/ }).press('Space')
  await click('Open dashboard')
  await button('Inspect service').waitFor()
  await page.reload()
  await button('Inspect service').waitFor()
  assert.equal(await button('Inspect client').count(), 0)
  assert.deepEqual(JSON.parse(readFileSync(registry)).folders, [notes, join(base, 'sources/sample/service')])
  assert.deepEqual(errors, [])
  console.log('Setup, project selection, dashboard, reload, Mirage, attachments, steering, queued restart and registry checks passed.')
}
try {
  await verify()
} finally {
  await browser?.close()
  server.kill()
  rmSync(base, { force: true, recursive: true })
}
