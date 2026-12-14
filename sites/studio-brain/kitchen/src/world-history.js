import { home } from './layout.js'
import { projectionFace } from './engine/thread-projector.js'

const date = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const gold = '#ffda9f',
  mint = '#90f2d6'
export function worldHistory(projectId) {
  const panels = new Map()
  let revision = 0, signature, connected = false, cached
  function panel(room) {
    const id = projectId(room)
    if (cached?.id === id && cached?.name === room.name) return cached
    const entries = panels.get(id)
    if (!entries) return null
    cached = {
      id,
      name: room.name,
      color: gold,
      workers: 1,
      key: JSON.stringify([id, room.name, entries, connected]),
      draw: canvas => draw(canvas, room, entries || []),
    }
    return cached
  }
  return {
    get revision() {
      return revision
    },
    update(jobs, online) {
      if (jobs) {
        panels.clear()
        for (const job of [...jobs].sort((a, b) => b.at - a.at)) {
          if (!job.id) continue
          if (!panels.has(job.id)) panels.set(job.id, [])
          const entries = panels.get(job.id)
          if (entries.length < 3) entries.push(job)
        }
      }
      connected = online
      const key = JSON.stringify([[...panels], connected])
      if (signature !== key) {
        signature = key
        cached = null
        revision++
      }
    },
    panel,
    draw(canvas) {
      panel(home)?.draw(canvas)
    },
  }
  function draw(canvas, room, entries) {
    const kitchen = room.platform === 'world'
    const count = entries.length
    // Keep the last row anchored near the emitter when only one job exists.
    const top = 18 + (3 - count) * 190
    const { ctx, label, block, rule } = projectionFace(canvas, top, 850)
    label('MIRAGE   /   ' + room.name.toUpperCase(), 80, top + 62, 38, gold, 630, 864)
    label(kitchen ? 'World changelog' : 'Project changelog',
      78, top + 146, 80, '#fcfdff', 620, 866)
    rule(top + 208)
    if (count > 1) {
      ctx.fillStyle = '#c7e8f558'
      ctx.fillRect(101, top + 302, 3, (count - 1) * 190)
    }
    for (let i = 0; i < count; i++) {
      const entry = entries[i]
      const y = top + 302 + i * 190
      const published = entry.state === 'finished'
      const color = published
        ? mint
        : entry.state === 'failed'
          ? '#ff998a'
          : gold
      const title = entry.title || (kitchen ? 'Mirage design change' : room.name + ' change')
      const status = (entry.state === 'working' && !connected ? 'Last seen · ' : '') + entry.step
      const time = date.format(entry.ended || entry.at)
      ctx.beginPath()
      ctx.arc(102, y, 19, 0, Math.PI * 2)
      ctx.fillStyle = '#101d2e'
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = color
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(102, y, 9, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      block(title, 152, y, 792, 120, 54, '#fcfdff', 600)
      label(status, 152, y + 94, 40, color, 540, 460)
      label(time, 944, y + 94, 37, '#c8d8e9', 500, 310, 'right')
    }
  }
}
