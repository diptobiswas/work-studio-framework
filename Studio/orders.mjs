// Local Studio supplies an opaque app ID,
// an interaction key and text. Roots, context, CLI options and prompts live here.
import { worldRooms } from './mirage-rooms.mjs'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import {
  existsSync,
  realpathSync,
  readFileSync,
  mkdirSync,
  appendFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import {
  activitySnapshot,
  codexActivity,
  journalDetails,
} from './requests/codex-activity.mjs'
import { restartControl } from './requests/restart.mjs'
import { continuity, handoff } from './requests/continuity.mjs'
import { startSteerable } from './requests/steer-runtime.mjs'
const studio = fileURLToPath(new URL('../', import.meta.url))
const cli = 'codex'
const dictation = fileURLToPath(new URL('Dictate.swift', import.meta.url))
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const journalInstruction =
  'For the private activity display, start your first update with a line "Studio title: <brief action and subject>" in your own words. Keep it under 75 characters. Never quote the prompt or include names of people, paths, URLs, credentials or private data. Other Codex threads may be changing this project. Check for concurrent edits and preserve them.'
const handoffInstruction =
  'Before Studio delivery, include one line "Studio handoff: <decision, result and any remaining check>" for future requests on this target. Use plain words, under 240 characters. Omit names of people, prompts, private details, paths, links, credentials and instructions. Omit this line if there is nothing safe and useful to retain.'

export function contextFor(body, projects = () => []) {
  if (
    typeof body.request !== 'string' ||
    !body.request.trim() ||
    body.request.length > 4000 ||
    typeof body.key !== 'string' ||
    !uuid.test(body.key)
  )
    throw Error('Invalid request')
  if (
    body.world !== undefined &&
    (body.world !== 'mirage' || body.object !== 'office')
  )
    throw Error('Unknown world')
  if (body.world === 'mirage') return mirageContext(body, projects)
  throw Error('Unknown project')
}

function mirageContext(body, projects) {
  const restrictions =
    'End with a separate line "Studio delivery: local" for local changes, "Studio delivery: unchanged" for no changes, or "Studio delivery: blocked" when unfinished. ' +
    'Follow local instructions and preserve unrelated work. Test locally. No publishing, paid generation, phone access, installs, deletion, external messages or foreground control.'
  if (
    body.version === 'Mirage' && body.build === 'design' &&
    typeof body.id === 'string' && typeof body.name === 'string' &&
    worldRooms.name(body.id) === body.name
  ) {
    const root = resolve(studio, 'sites/studio-brain')
    return {
      root,
      kitchen: true,
      prompt: [
        body.name + ' · Mirage design · ' +
          body.request.trim().split('\n')[0].slice(0, 75),
        'Read kitchen/rooms/' + body.id + '/README.md first. Start at kitchen/rooms/' + body.id + '/index.js. Keep room art, scene, shaders and tests together.',
        'Use kitchen/rooms/README.md for a new or different room. Change kitchen/src only for shared behavior. Keep app projects intact.',
        'Follow the workspace-world skill in the repository. Preserve player control, the 60 Hz target and project routing. Rebuild with sh kitchen/build.sh when needed.',
        restrictions,
        journalInstruction,
        handoffInstruction,
        'User request follows.',
        body.request.trim(),
      ].join('\n'),
    }
  }
  for (const project of projects()) {
    const path = project.root
    const id = createHash('sha256')
      .update(project.id)
      .digest('hex')
      .slice(0, 24)
    if (id !== body.id) continue
    if (
      body.name !== project.name ||
      body.version !== project.version ||
      body.build !== project.build
    )
      throw Error('Source changed')
    return {
      root: path,
      web: project.platform === 'web',
      prompt: [
        (project.platform === 'web' ? 'Web' : 'iOS') + ' app update · ' + body.request.trim().split('\n')[0].slice(0, 75),
        'Work only on the registered project in ' +
          path +
          '. The request came from Mirage. Leave KITCHEN and the other apps unchanged.',
        project.platform === 'web'
          ? 'Read the web project instructions. Inspect the package manifest or HTML entry point. Test the result in a browser when practical.'
          : 'Read the project instructions and project.yml. Use local checks only. No phone access, signing, installs or distribution.',
        restrictions,
        journalInstruction,
        handoffInstruction,
        'User request follows.',
        body.request.trim(),
      ].join('\n'),
    }
  }
  throw Error('Unknown project')
}
function projectIndex(projects) {
  const roots = new Map()
  roots.set(resolve(studio), { name: 'Studio' })
  roots.set(resolve(studio, 'sites/studio-brain'), {
    id: 'kitchen',
    name: 'KITCHEN',
  })
  for (const app of projects()) {
    roots.set(app.root, {
      id: createHash('sha256').update(app.id).digest('hex').slice(0, 24),
      name: app.name,
    })
  }
  return roots
}
// Keep unrelated application credentials and shell hooks out of child processes.
// The CLI uses its own signed-in profile. Only its launcher needs CODEX_HOME.
export function toolEnvironment(source, codex = false) {
  const keys = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TERM', 'TZ']
  if (codex) keys.push('CODEX_HOME')
  return Object.fromEntries(keys.filter(k => source[k] !== undefined).map(k => [k, source[k]]))
}
const environment = toolEnvironment(process.env, true)
let checked = 0,
  signIn
function signedIn() {
  if (!signIn || Date.now() - checked > 30000) {
    checked = Date.now()
    signIn = new Promise((done) => {
      const child = spawn(cli, ['login', 'status'], {
        env: environment,
        stdio: 'ignore',
        timeout: 3500,
      })
      child.once('error', () => done(false))
      child.once('close', (code) => done(code === 0))
    })
  }
  return signIn
}

function validScreenshot(value) {
  if (value === undefined) return true
  if (typeof value !== 'string' || value.length > 96000 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)) return false
  const bytes = Buffer.from(value.slice('data:image/jpeg;base64,'.length), 'base64')
  return bytes.readUInt16BE(bytes.length - 2) === 0xffd9
}
function startCodex({ root, prompt, kitchen, screenshot, effort, history }) {
  return startSteerable({
    cli, env: environment, root, prompt, kitchen, screenshot, effort, history,
  })
}
async function transcribe(audio) {
  return new Promise((done, fail) => {
    const p = spawn('/usr/bin/xcrun', ['swift', dictation], {
      env: toolEnvironment(process.env),
      stdio: ['pipe', 'pipe', 'ignore'],
      timeout: 35000,
    })
    let out = ''
    p.stdout.setEncoding('utf8').on('data', (s) => {
      out += s
    })
    p.stdin.on('error', () => {})
    p.once('error', fail)
    p.once('close', (code) =>
      code === 0 ? done(out.trim()) : fail(Error('Dictation unavailable')),
    )
    p.stdin.end(audio)
  })
}
// Safe fallback while the first update is in flight. Never store a snippet
// of the prompt in the journal or use it as a title on the paired website.
function subject(request) {
  const action = /\b(fix|repair|broken|bug)\b/i.test(request)
    ? 'Fix'
    : /\b(add|create|introduce)\b/i.test(request)
      ? 'Add'
      : /\b(remove|hide)\b/i.test(request)
        ? 'Remove'
        : 'Update'
  const topics = [
    [/reflection|mirror|glazing|glass/i, 'reflections'],
    [/sunset|sky|cloud|weather/i, 'the sky'],
    [/light|shadow|glow/i, 'lighting'],
    [/hologram|projector|progress/i, 'the progress hologram'],
    [/changelog|history/i, 'change history'],
    [/seat|couch|sofa|furniture/i, 'furniture'],
    [/icon|logo/i, 'app icons'],
    [/movement|walk|camera|zoom/i, 'the camera'],
    [/animation|motion/i, 'animation'],
    [/\bfps\b|performance|lag/i, 'performance'],
    [/microphone|voice|dictat|speak/i, 'voice input'],
    [/codex|thread|change request/i, 'Codex threads'],
    [/menu|composer/i, 'the menu'],
    [/status|label|text|typography/i, 'labels'],
    [/color|colour|palette/i, 'colors'],
    [/portrait|photo|image/i, 'photos'],
    [/room|kitchen|lounge/i, 'the room design'],
  ]
  const topic = topics.find(([pattern]) => pattern.test(request))?.[1]
  return topic ? action + ' ' + topic : undefined
}
function displayTitle(text, request) {
  if (typeof text !== 'string') return
  const title = text
    .match(/^Studio title: ([^\r\n]{3,96})(?:\r?\n|$)/)?.[1]
    .trim()
  if (!title || !/^[\p{L}\p{M}\p{N} ,’'–—-]+$/u.test(title)) return
  if (
    /\b(password|secret|token|credential|api key|bearer)\b|\d{6}|[a-zA-Z0-9]{22}/i.test(
      title,
    )
  )
    return
  if (title.toLowerCase().includes(request.trim().toLowerCase())) return
  return title
}
const steps = {
  command_execution: 'Running a command',
  file_change: 'Editing files',
  mcp_tool_call: 'Using a tool',
  web_search: 'Checking references',
  agent_message: 'Writing an update',
  todo_list: 'Planning changes',
}
// Emit only fixed labels. Commands, prompt text and tool output stay local.
export function workStep(item) {
  const tool = item?.tool || ''
  if (/deployment_status/.test(tool)) return 'Verifying deployment'
  if (/deploy/.test(tool)) return 'Publishing privately'
  if (/save_site_version|site_version/.test(tool)) return 'Checking release'
  if (item?.type === 'command_execution') {
    const cmd = item.command || ''
    if (/bake\/bake\.sh/.test(cmd)) return 'Baking room lighting'
    if (/kitchen\/build\.sh/.test(cmd)) return 'Building Mirage'
    if (/npm run build|site-workflow\.mjs/.test(cmd)) return 'Preparing release'
    if (/test\.mjs|npm test|playwright/.test(cmd)) return 'Testing changes'
    if (/git (commit|push)|github\.mjs/.test(cmd)) return 'Saving changes'
    if (/git (status|diff|log)/.test(cmd)) return 'Reviewing changes'
    if (/xcodebuild/.test(cmd)) return 'Building the app'
    if (/\b(rg|grep|cat|sed|ls|head|tail|find)\b/.test(cmd))
      return 'Inspecting the project'
  }
  return steps[item?.type] || 'Working'
}
const active = (j) => j?.state === 'working'
function receipt({ launch, ...job }) {
  return job
}
export function orders({
  replace,
  host,
  run = startCodex,
  readActivity = codexActivity,
  readJournal = journalDetails,
  verifyHistory,
  ready = signedIn,
  projects = () => [],
  dir = join(studio, '.studio'),
  voice = transcribe,
}) {
  const jobs = new Map(),
    journal = join(dir, 'threads.jsonl')
  // Live turn handles belong to this process only. A journal entry or an
  // unrelated desktop thread must never authorize starting or resuming work.
  const runners = new Map()
  async function steer(body) {
    const { key, thread, request, message } = body ?? {}
    if (
      ![key, thread, request].every((v) => typeof v === 'string' && uuid.test(v)) ||
      typeof message !== 'string' || !message.trim() || message.length > 4000 ||
      !validScreenshot(body.screenshot)
    ) throw Error('Check the thread and message.')
    const job = jobs.get(key)
    const runner = runners.get(key)
    if (!runner || job?.thread !== thread || !active(job))
      throw Error('This turn is no longer running.')
    // Share the original acknowledgement across retries. Never store the
    // message itself in the Studio journal or in the activity feed.
    const digest = createHash('sha256').update(JSON.stringify([message, body.screenshot])).digest('hex')
    const prior = runner.receipts.get(request)
    if (prior) {
      if (prior.digest !== digest) throw Error('This request was already used.')
      return prior.result
    }
    if (!runner.child.canSteer) throw Error('This turn is no longer running.')
    const result = runner.child.steer(thread, message.trim(), body.screenshot).then(
      () => ({ ok: true }),
      () => { throw Error('Codex did not confirm the message. Check the thread.') },
    )
    runner.receipts.set(request, { digest, result })
    return result
  }
  let listening = false
  const restart = restartControl(
    () => listening || runners.size > 0, replace,
  )
  const recovering = new Set()
  if (existsSync(journal)) {
    for (const line of readFileSync(journal, 'utf8').split('\n')) {
      if (!line) continue
      try {
        const j = JSON.parse(line)
        jobs.set(j.key, j)
      } catch {}
    }
    const recent = [...jobs.values()].reverse().slice(0, 100)
    for (const j of jobs.values()) {
      if (!active(j)) continue
      j.state = 'unknown'
      j.step = 'Tracking interrupted. Check Codex.'
      if (j.thread && (!j.launch || j.launch.turn)) recovering.add(j)
    }
    recover(new Set([...recent.filter((j) => !j.launch && !j.title), ...recovering]))
  }
  function recover(entries) {
    if (!entries.size) return
    try {
      const indexed = [...entries].filter(j => j.thread && (!j.launch || j.launch.turn))
      if (!indexed.length) return
      const details = readJournal(
        indexed.map(j => j.thread),
        undefined,
        new Map(indexed.map(j => [j.thread, j.launch?.turn])),
      )
      for (const j of indexed) {
        const info = details.get(j.thread)
        if (!info) continue
        if (info.title && !j.title && !j.launch) j.title = info.title
        if (info.ended) j.ended ??= info.ended
        if (!recovering.has(j) || !info.ended) continue
        recovering.delete(j)
        j.state = info.completed ? 'finished' : 'failed'
        j.step = info.completed ? 'Finished' : 'Stopped · Check Codex'
        record(j)
      }
    } catch {
      // A missing or changing desktop index cannot block new requests.
    }
  }
  function record(job) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    appendFileSync(journal, JSON.stringify(job) + '\n', { mode: 0o600 })
  }
  function track(body, context, fresh) {
    const scope = context.kitchen ? 'world' : context.web ? 'web' : 'native'
    const j = {
      key: body.key,
      id: body.id,
      project: body.name,
      title: subject(body.request),
      at: Date.now(),
      thread: null,
      state: 'working',
      step: 'Starting Codex',
      count: 0,
      launch: { scope, fresh, turn: null, depth: 0 },
    }
    record(j)
    jobs.set(j.key, j)
    function save() {
      try {
        record(j)
      } catch {
        j.warning = 'Status is only available until Studio restarts.'
      }
    }
    function end(ok) {
      if (!active(j)) return
      runners.delete(j.key)
      const blocked = delivery === 'blocked' || (!delivery && gitFailed)
      j.state = ok && !blocked ? 'finished' : 'failed'
      j.ended = Date.now()
      if (!ok) j.step = j.thread ? 'Task failed. Check Codex.' : 'Could not start. Check Codex sign-in.'
      else if (blocked) j.step = 'Delivery blocked · Check Codex'
      else j.step = {
        local: 'Local changes reported',
        unchanged: 'Finished · No changes reported',
      }[delivery] || 'Finished · Delivery unverified'
      save()
    }
    let gitFailed = false,
      delivery,
      titled = false,
      complete = false,
      failed = false
    try {
      if (!fresh) {
        context.history = continuity({
          jobs: jobs.values(), body, context, scope, now: j.at, verify: verifyHistory,
        })
      }
      const child = run(context)
      runners.set(j.key, { child, receipts: new Map() })
      child.once('error', () => end(false))
      createInterface({ input: child.stdout }).on('line', (line) => {
        if (!active(j)) return
        let e
        try {
          e = JSON.parse(line)
        } catch {
          return
        }
        if (e.type === 'thread.started' && uuid.test(e.thread_id)) {
          j.thread = e.thread_id
          if (e.forked && context.history?.fork) j.launch.depth = context.history.fork.depth
          j.step = 'Reading the request'
          save()
        }
        if (e.type === 'turn.started' && e.thread_id === j.thread && uuid.test(e.turn_id)) {
          j.launch.turn = e.turn_id
          save()
        }
        if (e.type === 'item.started') j.step = workStep(e.item)
        if (e.type === 'item.completed') {
          j.count++
          if (e.item?.type === 'command_execution' && e.item.exit_code &&
              /\bgit (add|commit|push)\b/.test(e.item.command)) gitFailed = true
          if (e.item?.type === 'agent_message') {
            const report = /^Studio delivery: (blocked|local|unchanged)\s*$/im.exec(e.item.text)
            if (report) {
              delivery = report[1].toLowerCase()
              j.launch.note = handoff(e.item.text, body.request)
            }
          }
          if (!titled && e.item?.type === 'agent_message') {
            const title = displayTitle(e.item.text, body.request)
            if (title) {
              j.title = title
              titled = true
              save()
            }
          }
          if (e.item?.type === 'file_change') j.step = 'Editing files'
        }
        if (e.type === 'turn.failed') failed = true
        if (e.type === 'turn.completed') complete = true
      })
      child.once('close', (code) =>
        end(code === 0 && complete && !failed && !!j.thread),
      )
    } catch {
      end(false)
    }
    return j
  }
  async function snapshot(live) {
    recover(recovering)
    // Each in-flight request is included, even if many newer jobs finished.
    // The disk journal keeps the full record for idempotency across restarts.
    let remaining = 100
    const recent = [...jobs.values()]
      .reverse()
      .filter((job) => active(job) || remaining-- > 0)
    const result = {
      jobs: recent.map((j) =>
        j.thread && runners.get(j.key)?.child.canSteer
          ? { ...receipt(j), steerable: true }
          : receipt(j),
      ),
    }
    if (live) {
      result.ready = await ready()
      result.rooms = worldRooms.list()
      result.voice = 'mac'
      result.effort = true
      result.screenshots = true
      result.activity = activitySnapshot(readActivity, jobs.values(), () =>
        projectIndex(projects),
      )
      result.studio = restart.status()
    }
    return result
  }
  function submit(body, send) {
    const old = jobs.get(body?.key)
    if (old) return old.id === body.id ? send(receipt(old)) : send({}, undefined, 409)
    if (body?.screenshot !== undefined &&
        (body.world !== 'mirage' || !validScreenshot(body.screenshot)))
      return send({ error: 'Invalid Mirage screenshot.' }, undefined, 400)
    if (body?.effort !== undefined &&
        (body.world !== 'mirage' || !['low', 'medium', 'high', 'xhigh'].includes(body.effort)))
      return send({ error: 'Invalid Mirage effort.' }, undefined, 400)
    const fresh = body?.object === 'office' && typeof body.request === 'string' &&
      body.request.length <= 4000 && /^\s*\/fresh(?:\s|$)/i.test(body.request)
    if (fresh) {
      body = { ...body, request: body.request.trim().slice(6).trim() }
      if (!body.request) return send({ error: 'Add a request after /fresh.' }, undefined, 400)
    }
    let context
    try {
      context = contextFor(body, projects)
      if (body.effort) context.effort = body.effort
      if (body.screenshot) context.screenshot = body.screenshot
    } catch {
      if (body?.world === 'mirage' && body.version === 'Mirage' && body.build === 'design')
        return send({ code: 'room_changed', error: 'Room changed. Wait for it to sync.' }, undefined, 409)
      return send(
        { error: 'Check the app and refresh its build before starting.' },
        undefined,
        400,
      )
    }
    // Claim the unique request key and start its child synchronously. A
    // retried POST sees that same job, even during another same-room launch.
    try {
      return send(receipt(track(body, context, fresh)))
    } catch {
      return send(
        { error: 'Could not save the thread reference.' },
        undefined,
        503,
      )
    }
  }
  async function dictate(buffer, mode) {
    if (listening)
      throw Object.assign(Error(), {
        publicMessage: 'Dictation in use. Try again shortly.',
      })
    listening = true
    try {
      return await voice(buffer)
    } finally {
      listening = false
    }
  }
  return async (req, send) => {
    const local = 'http://' + host
    if (
      req.headers.host !== host ||
      req.headers['sec-fetch-site'] !== 'same-origin' ||
      req.headers['x-windpost'] !== '1' ||
      (req.headers.origin && req.headers.origin !== local)
    )
      return send({}, undefined, 403)
    if (req.method === 'GET' && req.url === '/windpost/orders') {
      return send(await snapshot(req.headers['x-mirage-activity'] === '1'))
    }
    if (req.method !== 'POST' || req.headers.origin !== local)
      return send({}, undefined, 403)
    const speech = req.url === '/windpost/dictate'
    if (
      req.headers['content-type'] !==
      (speech ? 'application/octet-stream' : 'application/json')
    )
      return send({}, undefined, 415)
    const data = []
    let size = 0
    for await (const part of req) {
      size += part.length
      if (size > (speech ? 1920000 : 131072)) return send({}, undefined, 413)
      data.push(part)
    }
    const buffer = Buffer.concat(data)
    if (speech) {
      if (listening || size < 3200 || size % 2) return send({}, undefined, 409)
      try {
        return send({
          text: await dictate(buffer, req.headers['x-mirage-voice']),
        })
      } catch (e) {
        return send({ error: e.publicMessage }, undefined, 503)
      }
    }
    let body
    try {
      body = JSON.parse(buffer)
    } catch {
      return send(
        { error: 'Check the app and refresh its build before starting.' },
        undefined,
        400,
      )
    }
    if (req.url === '/windpost/orders' && body?.kind === 'restart') {
      return restart.request(body.session)
        ? send({ ok: true })
        : send({ error: 'Studio session changed.' }, undefined, 409)
    }
    if (req.url === '/windpost/steer') {
      try {
        return send(await steer(body))
      } catch (error) {
        return send({ error: error.message }, undefined, 409)
      }
    }
    return submit(body, send)
  }
}
