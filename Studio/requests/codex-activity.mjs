// Local Codex Desktop has its own app server. A second app server reports its
// own loaded sessions, so read the persisted turn index across processes.
// Keep this adapter read-only. No prompts, tool arguments, replies or logs.
import { DatabaseSync } from 'node:sqlite'
import { homedir } from 'node:os'
import { join } from 'node:path'

const steps = {
  commandExecution: 'Running a command',
  fileChange: 'Editing files',
  mcpToolCall: 'Using a tool',
  webSearch: 'Searching the web',
  agentMessage: 'Writing an update',
  subAgentActivity: 'Coordinating agents',
  imageGeneration: 'Generating an image',
  imageView: 'Viewing an image',
  userMessage: 'Reading the request',
  contextCompaction: 'Organizing context',
  sleep: 'Waiting',
}
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

// Forks can include earlier turns and Desktop can append newer ones. Select
// the acknowledged Studio turn. Only pre-upgrade receipts use the first turn.
export function journalDetails(
  threads,
  home = process.env.CODEX_HOME || join(homedir(), '.codex'),
  turns = new Map(),
) {
  const metadata = new Map()
  let state, history
  try {
    state = new DatabaseSync(join(home, 'state_5.sqlite'), {
      readOnly: true,
      timeout: 40,
    })
    history = new DatabaseSync(join(home, 'thread_history_1.sqlite'), {
      readOnly: true,
      timeout: 40,
    })
    const sidebar = state.prepare('SELECT name FROM threads WHERE id=?')
    const first = history.prepare(`SELECT status, completed_at FROM thread_turns
      WHERE thread_id=? ORDER BY rollout_ordinal LIMIT 1`)
    const exact = history.prepare(`SELECT status, completed_at FROM thread_turns
      WHERE thread_id=? AND turn_id=?`)
    for (const id of threads) {
      if (!uuid.test(id)) continue
      const turn = turns.get(id)
      const row = turn === undefined ? first.get(id) : exact.get(id, turn)
      metadata.set(id, {
        title: sidebar
          .get(id)
          ?.name?.replace(/[\x00-\x1f\x7f]+/g, ' ')
          .trim()
          .slice(0, 96),
        ended: row?.completed_at ? row.completed_at * 1000 : undefined,
        completed: row?.status === 'completed',
      })
    }
    return metadata
  } finally {
    history?.close()
    state?.close()
  }
}

// Isolate the version-specific SQLite schema here. Opening the current files
// for each snapshot also handles the desktop app replacing its database.
export function codexActivity(
  home = process.env.CODEX_HOME || join(homedir(), '.codex'),
) {
  const open = (file) =>
    new DatabaseSync(join(home, file), { readOnly: true, timeout: 40 })
  let history, state
  try {
    history = open('thread_history_1.sqlite')
    state = open('state_5.sqlite')
    const running = history
      .prepare(
        `
      SELECT t.thread_id AS thread, t.started_at AS started,
        (SELECT item_type FROM thread_items WHERE thread_id=t.thread_id AND turn_id=t.turn_id
          ORDER BY rollout_ordinal DESC LIMIT 1) AS kind
      FROM thread_turns t
      WHERE t.status='inProgress' AND t.completed_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM thread_turns newer WHERE newer.thread_id=t.thread_id
        AND newer.rollout_ordinal>t.rollout_ordinal
      ) ORDER BY t.started_at DESC, t.thread_id`,
      )
      .all()
    const info = state.prepare(`SELECT name,cwd,thread_source,
      (SELECT parent_thread_id FROM thread_spawn_edges WHERE child_thread_id=threads.id) AS parent
      FROM threads WHERE id=? AND archived=0`)
    const list = new Map()
    for (const { thread, started, kind } of running) {
      if (!uuid.test(thread)) continue
      const meta = info.get(thread)
      if (!meta) continue
      list.set(thread, {
        thread,
        root: meta.cwd,
        // Use the sidebar name. The legacy title/preview can be a raw prompt.
        title:
          meta.name
            ?.replace(/[\x00-\x1f\x7f]+/g, ' ')
            .trim()
            .slice(0, 120) || '',
        at: started * 1000,
        step: steps[kind] || 'Working',
        child: meta.thread_source === 'subagent',
        parent: meta.parent,
        agents: 0,
      })
    }
    // Nested worker turns belong to the user-facing conversation.
    for (const item of list.values()) {
      if (!item.child) continue
      let p = item.parent
      for (let i = 0; p && i < list.size; i++) {
        const owner = list.get(p)
        if (!owner) break
        if (!owner.child) {
          owner.agents++
          break
        }
        p = owner.parent
      }
    }
    return [...list.values()].filter((item) => !item.child)
  } finally {
    history?.close()
    state?.close()
  }
}

// All the fields leaving the loopback bridge are selected explicitly. A job
// might be starting before its turn appears in the index. Correlate by thread,
// never by project, since multiple conversations can work in the same folder.
export function activitySnapshot(read, records, projects) {
  const entries = [...records]
  const known = new Map(
    entries.filter((j) => j.thread).map((j) => [j.thread, j]),
  )
  const threads = new Map()
  let connected = true
  try {
    const roots = projects()
    for (const turn of read()) {
      const job = known.get(turn.thread)
      let room = roots.get(turn.root)
      // The desktop index covers every workspace on this Mac. Only Studio
      // jobs and exact registered project roots belong in this dashboard.
      if (!job && !room) continue
      // The Studio checkout is shared. An exact world name is useful for
      // display, but never determines the destination of a submission.
      if (
        room?.name === 'Studio' &&
        !room.id &&
        turn.title.toUpperCase() === 'KITCHEN'
      )
        room = { id: 'kitchen', name: 'KITCHEN' }
      const id = job?.id || room?.id
      const project = job?.project || room?.name
      threads.set(turn.thread, {
        thread: turn.thread,
        id,
        project,
        title:
          (job?.state === 'working' && (job.title || (job.launch?.depth && project + ' update'))) ||
          turn.title ||
          (project ? project + ' update' : 'Thread · ' + turn.thread.slice(-6)),
        at: turn.at,
        step: job?.state === 'working' && job.count > 0 ? job.step : turn.step,
        ...(job?.state === 'working' ? { count: job.count } : {}),
        agents: turn.agents,
      })
    }
  } catch {
    // Schema drift or an inaccessible index must not prevent new C requests.
    connected = false
  }
  for (const j of entries) {
    if (j.state !== 'working' || threads.has(j.thread)) continue
    threads.set(j.thread || j.key, {
      ...(!j.thread ? { key: j.key } : {}),
      thread: j.thread,
      id: j.id,
      project: j.project,
      title: j.title || (j.project || 'Studio') + ' update',
      at: j.at,
      step: j.step,
      count: j.count,
      agents: 0,
    })
  }
  return {
    connected,
    threads: [...threads.values()].sort((a, b) => b.at - a.at),
  }
}
