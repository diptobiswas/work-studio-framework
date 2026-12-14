// The Mac journal is authoritative. Nothing is stored in browser storage.
import { home, wings, iconFor } from './layout.js'

const el = (id) => document.getElementById(id)
const date = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const states = {
  finished: 'Finished',
  working: 'In progress',
  failed: 'Failed',
  unknown: 'Tracking interrupted',
}

export function changeLog(resolveRoom) {
  const menu = el('book'),
    toggle = el('openLog'),
    panel = el('changeLog')
  const entries = el('logEntries'),
    filter = el('logProject')
  const journal = new Map()
  let rendered,
    connected = true
  function render() {
    if (panel.hidden) return
    const jobs = [...journal.values()].sort((a, b) => b.at - a.at)
    const projects = new Map(
      wings.filter((r) => r.platform === 'world')
        .map((r) => [r.id, r === home ? 'Kitchen · Mirage world' : r.name]),
    )
    for (const j of jobs) {
      if (!projects.has(j.id)) {
        const room = resolveRoom(j.id)
        projects.set(
          j.id,
          room?.name || j.project || 'Project ' + j.id.slice(-5),
        )
      }
    }
    const signature = JSON.stringify([
      connected,
      filter.value,
      [...projects],
      jobs,
    ])
    if (rendered === signature) return
    rendered = signature
    for (const [id, name] of projects) {
      const option = [...filter.options].find((o) => o.value === id)
      if (option) option.text = name
      else filter.add(new Option(name, id))
    }
    const selected = jobs.filter((j) => !filter.value || filter.value === j.id)
    const working = selected.filter((j) => j.state === 'working').length
    el('logCount').textContent = !connected
      ? 'Last synced'
      : working
        ? working + ' running'
        : selected.length + (selected.length === 1 ? ' request' : ' requests')
    const old = new Map(
      [...entries.children].map((row) => [row.dataset.key, row]),
    )
    selected.forEach((j, index) => {
      const key = j.key || j.thread || j.id + '-' + j.at
      let row = old.get(key)
      if (!row) {
        row = document.createElement('article')
        row.dataset.key = key
        row.innerHTML =
          '<img alt=""><div><header><span></span><time></time></header><strong></strong><p></p><a>Open in Codex ↗</a></div>'
      }
      old.delete(key)
      if (entries.children[index] !== row)
        entries.insertBefore(row, entries.children[index] || null)
      row.dataset.state = j.state
      const room = resolveRoom(j.id)
      const src = room ? iconFor(room) : './mark-rooms.webp'
      const image = row.querySelector('img')
      if (image.getAttribute('src') !== src) image.src = src
      row.querySelector('span').textContent = projects.get(j.id)
      const time = row.querySelector('time')
      time.dateTime = new Date(j.at).toISOString()
      time.textContent = date.format(j.at)
      row.querySelector('strong').textContent =
        j.title ||
        (j.id === 'kitchen' ? 'Mirage design change' : 'Project change') +
          (j.thread ? ' · ' + j.thread.slice(-6) : '')
      const step =
        !connected && j.state === 'working'
          ? 'Last seen · ' + j.step
          : j.state === 'working' || (j.state === 'finished' && j.step)
            ? j.step
            : states[j.state]
      const duration = j.ended > j.at ? Math.ceil((j.ended - j.at) / 1000) : 0
      const elapsed =
        duration >= 60
          ? Math.floor(duration / 60) + 'm ' + (duration % 60) + 's'
          : duration + 's'
      row.querySelector('p').textContent = [
        step,
        j.count ? j.count + (j.count === 1 ? ' step' : ' steps') : '',
        duration ? elapsed : '',
        j.state === 'failed' ? j.step : '',
      ]
        .filter(Boolean)
        .join(' · ')
      const link = row.querySelector('a')
      link.hidden = !j.thread
      if (j.thread)
        link.href = 'codex://threads/' + encodeURIComponent(j.thread)
    })
    for (const row of old.values()) row.remove()
    if (!selected.length) {
      const empty = document.createElement('p')
      empty.textContent = 'Changes you send with C will appear here.'
      entries.append(empty)
    }
  }
  function page(open) {
    panel.hidden = !open
    el('directory').hidden = open
    el('booktitle').textContent = open ? 'Changelog' : 'Rooms'
    toggle.querySelector('span').textContent = open ? 'Rooms' : 'Changelog'
    toggle.setAttribute('aria-expanded', String(open))
    menu.scrollTop = 0
  }
  function show(id) {
    page(true)
    filter.value = ''
    render()
    if (id) {
      filter.value = id
      render()
    }
    toggle.focus({ preventScroll: true })
  }
  toggle.onclick = () => (panel.hidden ? show() : page(false))
  filter.onchange = render
  menu.addEventListener('cancel', () => page(false))
  return {
    show,
    reset: () => page(false),
    update(jobs, online = connected) {
      connected = online
      for (const j of jobs) {
        const key = j.key || j.thread || j.id + '-' + j.at
        const previous = journal.get(key)
        if (previous && previous.state !== 'working' && j.state === 'working')
          continue
        journal.set(key, j)
      }
      render()
    },
  }
}
