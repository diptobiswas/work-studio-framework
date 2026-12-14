import { iconFor } from './layout.js'

const el = (id) => document.getElementById(id)
function text(node, value) {
  if (node.textContent !== value) node.textContent = value
}
function elapsed(at) {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000))
  if (seconds < 60) return seconds + 's'
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm'
  return (
    Math.floor(seconds / 3600) + 'h ' + Math.floor((seconds % 3600) / 60) + 'm'
  )
}

// Only rows backed by an active Mac turn can accept a message.
function rows(container, items, detail, select) {
  const existing = new Map(
    [...container.children].map((n) => [n.dataset.key, n]),
  )
  items.forEach(({ item, room, job }, i) => {
    const key =
      item.thread || 'pending-' + (item.key || item.id + '-' + item.at)
    const linked = !job && detail && !!item.thread
    const tag = job ? 'button' : linked ? 'a' : 'div'
    let row = existing.get(key)
    if (row?.localName !== tag) {
      row?.remove()
      row = document.createElement(tag)
      row.dataset.key = key
      row.className = 'workRow'
      row.innerHTML =
        '<img alt=""><strong></strong><small></small><time></time>'
      if (linked)
        row.href = 'codex://threads/' + encodeURIComponent(item.thread)
    }
    existing.delete(key)
    if (container.children[i] !== row)
      container.insertBefore(row, container.children[i] || null)
    const [image, title, stage, time] = row.children
    const icon = room ? iconFor(room) : './mark-rooms.webp'
    if (image.getAttribute('src') !== icon) image.src = icon
    text(title, item.title)
    const label =
      item.project && item.project !== item.title ? item.project : 'Codex'
    const agents = item.agents
      ? ' · ' + item.agents + (item.agents === 1 ? ' agent' : ' agents')
      : ''
    const prefix = detail ? label + ' · ' : agents ? '' : 'Codex · '
    text(stage, prefix + item.step + agents)
    text(time, elapsed(item.at))
    if (job) {
      row.onclick = () => select(job, item.title, icon)
      row.setAttribute(
        'aria-label',
        'Steer ' + item.title + ' · ' + label + ' · ' + item.step,
      )
    }
    if (linked) row.title = 'Open in Codex · ' + item.title
  })
  for (const row of existing.values()) row.remove()
}
export function activityPanel(resolveRoom, current, refresh, select) {
  let feed,
    steerable = new Map(),
    running = new Set()
  const small = matchMedia('(max-width: 700px), (max-height: 540px)')
  function render() {
    if (!feed) return
    const room = current()
    const all = feed.threads.map((item) => ({
      item,
      job: steerable.get(item.thread),
      room: item.id ? resolveRoom(item.id) : null,
    }))
    if (room)
      all.sort((a, b) => Number(b.room === room) - Number(a.room === room))
    const limit = small.matches ? 1 : 3
    const count = all.length
    el('now').hidden = !count
    el('threads').hidden = false
    const hint = feed.connected ? '' : ' · Index unavailable'
    text(
      el('threadCount'),
      count
        ? count + ' active' + hint
        : feed.connected
          ? 'No active threads'
          : 'Codex activity unavailable',
    )
    rows(el('liveRows'), all.slice(0, limit), false, select)
    el('moreLive').hidden = count <= limit
    if (count > limit)
      text(el('moreLive'), '+' + (count - limit) + ' more in Rooms')
    rows(el('threadRows'), all, true, select)
  }
  small.addEventListener('change', render)
  return {
    render,
    update(next, jobs = []) {
      // The sample library has no Codex index.
      if (next === undefined) return
      steerable.clear()
      for (const job of jobs)
        if (job.steerable && job.key && job.thread && job.state === 'working')
          steerable.set(job.thread, job)
      if (next?.connected) {
        const active = new Set(
          next.threads.filter((t) => t.id && t.thread).map((t) => t.thread),
        )
        if ([...running].some((thread) => !active.has(thread))) refresh()
        running = active
      }
      feed = next || { threads: [], connected: false }
      render()
    },
  }
}
