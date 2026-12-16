import { displayFor } from '../rooms/displays.js'
import { worldHistory } from './world-history.js'
import { local } from '../../factory/src/ledger.js'
import { wings, places, iconFor } from './layout.js'
const headers = { 'X-Windpost': '1' }
export function status(state, app) {
  if (!app) return state.loading ? 'Reading Studio' : 'No project data'
  if (app.platform === 'world') return 'World design'
  if (!local && app.mac)
    return state.connected ? 'Web · ' + app.build : 'Mac offline'
  if (!local || !state.online)
    return state.online ? 'Saved snapshot' : 'Studio offline'
  return app.platform === 'native' ? 'iOS · Build ' + app.build : 'Web · ' + app.build
}
export function feed(notify) {
  const state = {
    apps: [],
    loading: true,
    online: false,
  }
  let timer,
    reading = false,
    nextLibrary = 0
  let saved = [],
    mac = [],
    stamp = ''
  function merge() {
    state.apps = mac.length
      ? mac.map((a) => ({ ...a, mac: true }))
      : saved
    for (const app of state.apps) {
      if (app.platform === 'web' && !app.icon) app.icon = './mark-web.webp'
    }
  }
  function fromMac(result) {
    const key = JSON.stringify([result?.online, result?.apps])
    if (stamp === key) return
    stamp = key
    state.connected = !!result?.online
    if (result?.apps?.length) mac = result.apps
    if (mac.length) {
      state.online = true
      merge()
      notify(state)
    }
  }
  async function read(path, wait) {
    const r = await fetch(path, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(wait),
    })
    if (!r.ok) throw Error()
    return r.json()
  }
  async function refresh(force = false) {
    if (reading || document.hidden) return
    reading = true
    clearTimeout(timer)
    const pending = []
    if (force || Date.now() >= nextLibrary) {
      pending.push(
        read(local ? '/windpost/apps?mirage' : '/api/factory', 7500)
          .then(({ apps }) => {
            if (!Array.isArray(apps)) throw Error()
            saved = apps
            merge()
            state.online = true
            nextLibrary = Date.now() + 44000
          })
          .catch(() => {
            state.online = mac.length > 0
          })
          .finally(() => {
            state.loading = false
            notify(state)
          }),
      )
    }
    await Promise.all(pending)
    reading = false
    if (!document.hidden)
      timer = setTimeout(refresh, 15000)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer)
    else refresh(true)
  })
  refresh()
  return { state, refresh, fromMac }
}

const font =
  '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
// A feather-light tinted glass field keeps white type readable as the
// viewpoint crosses timber, upholstery and the bright opening to the lake.
function glass(ctx, x, y, w, h, color) {
  ctx.save()
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'
  const tint = ctx.createLinearGradient(x, y, x + w, y + h)
  tint.addColorStop(0, '#282436ba')
  tint.addColorStop(0.64, '#151825a6')
  tint.addColorStop(1, '#19152683')
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(44, h / 6))
  ctx.fillStyle = tint
  ctx.fill()
  ctx.strokeStyle = color + '85'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}
// A recessed light beside the doorway. The glyph and text both convey the
// state, including when the phone cannot be reached. Draw on catalog changes.
function threshold(c, y, name, text, color, type) {
  c.save()
  c.translate(0, y)
  const tint = c.createLinearGradient(0, 0, 980, 280)
  tint.addColorStop(0, '#101524ef')
  tint.addColorStop(0.5, '#15192bd9')
  tint.addColorStop(1, '#282339a6')
  c.beginPath()
  c.roundRect(22, 16, 980, 248, 65)
  c.fillStyle = tint
  c.fill()
  const rim = c.createLinearGradient(0, 0, 910, 170)
  rim.addColorStop(0, color)
  rim.addColorStop(0.46, '#ffffff80')
  rim.addColorStop(1, '#ffffff3a')
  c.lineWidth = 3.5
  c.strokeStyle = rim
  c.stroke()
  c.save()
  c.translate(159, 140)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.lineWidth = 4
  c.strokeStyle = color
  c.shadowColor = color
  c.shadowBlur = 12
  for (let i = 0; i < 3; i++) {
    c.beginPath()
    c.arc(0, 0, 83, i * 2.094 + 0.28, i * 2.094 + 2.17)
    c.stroke()
  }
  c.beginPath()
  c.arc(0, 0, 62, 0, Math.PI * 2)
  c.fillStyle = color + '27'
  c.fill()
  c.lineWidth = 7
  c.stroke()
  c.scale(1.37, 1.37)
  c.beginPath()
  if (type === 'installed') {
    c.moveTo(-21, 0)
    c.lineTo(-5, 15)
    c.lineTo(21, -15)
  } else if (type === 'offloaded') {
    c.moveTo(0, -22)
    c.lineTo(0, 18)
    c.moveTo(-16, 4)
    c.lineTo(0, 19)
    c.lineTo(16, 4)
  } else if (type === 'web') {
    c.ellipse(0, 0, 18, 44, 0, 0, Math.PI * 2)
    c.moveTo(-44, 0)
    c.lineTo(44, 0)
  } else if (typeof type === 'function') {
    type(c)
  } else {
    c.moveTo(-18, 0)
    c.lineTo(18, 0)
  }
  c.stroke()
  c.restore()
  c.textAlign = 'left'
  c.shadowColor = '#161323'
  c.shadowBlur = 7
  c.font = '560 94px ' + font
  c.fillStyle = 'white'
  c.fillText(name, 290, 128, 660)
  c.font = '530 72px ' + font
  c.fillStyle = color
  c.fillText(text, 293, 217, 654)
  c.restore()
}
export function instruments() {
  const cards = new Map()
  let cardRevision = 0
  // The directory and Codex poll independently. Resolve the project again
  // when either arrives. A matching title or app name alone cannot light a room.
  const threads = new Map()
  let activity = []
  let nextRotation
  function setActivity(next) {
    activity = next?.threads || []
    syncThreads()
  }
  function syncThreads() {
    clearTimeout(nextRotation)
    if (!activity.length && !threads.size) return
    let delay = Infinity
    const now = Date.now()
    for (const room of places) {
      const id = room.id
      const jobs = id ? activity.filter((t) => t.id === id) : []
      if (!jobs.length) {
        if (threads.delete(room)) cardRevision++
        continue
      }
      // A stable rotation follows the thread, even if a newer job pushes it
      // down the list. The stream can stay silent between updates, and
      // reduced motion freezes the world clock, so schedule the next slide.
      const prev = threads.get(room)
      const identity = (job) => job.key || job.thread || job.at
      let index = prev
        ? jobs.findIndex((job) => identity(job) === prev.focus)
        : 0
      let since = prev?.since ?? now
      if (index < 0 || (prev?.jobs.length === 1 && jobs.length > 1)) {
        index = 0
        since = now
      } else if (jobs.length > 1 && now - since >= 8500) {
        index = (index + 1) % jobs.length
        since = now
      }
      if (jobs.length > 1) delay = Math.min(delay, since + 8500 - now)
      const job = jobs[index]
      const minutes = Math.max(0, Math.floor((now - job.at) / 60000)) || 0
      const workers = 1 + (job.agents || 0)
      const key = JSON.stringify([room.name, index, jobs.length, job, minutes])
      const color = room.ink || '#6af8ff'
      threads.set(room, {
        key,
        jobs,
        index,
        since,
        focus: identity(job),
        workers,
        minutes,
        color,
      })
      // Retain every live job, but only invalidate the texture on visible changes.
      if (prev?.key === key) continue
      cardRevision++
    }
    if (Number.isFinite(delay)) nextRotation = setTimeout(syncThreads, delay)
  }
  const feeds = new Map()
  for (const room of wings) {
    const design = displayFor(room)
    if (!design?.feed) continue
    feeds.set(room, design.feed(local, () => {
      wingCard(room, {})
      cardRevision++
    }))
  }
  function wingCard(room, state) {
    const app = room.platform === 'world' ? room : state.apps.find((a) => a.id === room.id)
    const design = displayFor(room)
    const feed = feeds.get(room)
    const world = room.platform === 'world'
    const key = JSON.stringify(feed ? feed.reading || null : [app, state.online, state.connected])
    const prev = cards.get(room)
    if (prev?.key === key) return
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = design?.size ?? 1024
    const card = {
      canvas: sheet,
      key,
      rev: 1,
      built: state.online && !!app && app.build !== 'Source only',
    }
    cards.set(room, card)
    const ctx = sheet.getContext('2d')
    if (design) {
      card.mask = design.draw(ctx, room.name, feed?.reading, threshold, font)
      wingIcon(ctx, room, app, card, design.color)
      return
    }
    const color = room.ink || '#6af8ff'
    const phone = c => c.roundRect(-18, -32, 36, 64, 7)
    threshold(ctx, 0, room.name, world ? room.label : status(state, app), color,
      room.platform === 'native' ? phone : 'web')
    ctx.save()
    glass(ctx, 14, 295, 996, 354, color)
    ctx.shadowColor = '#1a0a22'
    ctx.shadowBlur = 12
    ctx.fillStyle = color
    ctx.font = '580 31px ' + font
    ctx.fillText(
      world
        ? 'M I R A G E    /    D E S I G N'
        : room.platform === 'web'
          ? 'W E B    /    P R O J E C T'
          : 'i O S    /    P R O J E C T',
      72,
      350,
    )
    ctx.fillStyle = 'white'
    ctx.font = '540 123px ' + font
    ctx.fillText(room.name, 62, 463, 901)
    ctx.font = '520 48px ' + font
    ctx.fillText(
      world ? room.label : status(state, app),
      74,
      561,
      880,
    )
    if (!world && app?.version)
      ctx.fillText('Version  ' + app.version, 74, 624, 826)
    ctx.restore()
    wingIcon(ctx, room, app, card, color)
  }
  function wingIcon(ctx, room, app, card, color) {
    const icon = iconFor(room, app)
    ctx.beginPath()
    ctx.roundRect(362, 692, 300, 300, 70)
    ctx.fillStyle = '#152539'
    ctx.fill()

    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.font = '600 158px ' + font
    ctx.fillText(room.name.slice(0, 1).toUpperCase(), 512, 900)
    if (icon) {
      const img = new Image()
      img.onload = () => {
        ctx.clearRect(336, 666, 352, 352)
        ctx.save()
        if (room.platform === 'native') {
          ctx.beginPath()
          ctx.roundRect(352, 682, 320, 320, 72)
          ctx.clip()
        }
        ctx.drawImage(img, 352, 682, 320, 320)
        ctx.restore()
        card.rev++
        cardRevision++
      }
      img.src = icon
    }
  }
  let revision = 0,
    lastKey = ''
  function draw(state) {
    const key = JSON.stringify(state)
    if (key === lastKey) return
    lastKey = key
    syncThreads()
    for (const room of wings) wingCard(room, state)
    revision++
  }
  draw({ apps: [], loading: true })
  return {
    history: worldHistory(room => room.id),
    cards,
    refreshRoom(room) {
      feeds.get(room)?.read()
    },
    startFeeds(player, visible) {
      for (const [room, feed] of feeds) {
        feed.read()
        displayFor(room).watch?.(room, player, visible, feed.read)
      }
    },
    threads,
    setActivity,
    get cardRevision() {
      return cardRevision
    },
    draw,
    get revision() {
      return revision
    },
  }
}
