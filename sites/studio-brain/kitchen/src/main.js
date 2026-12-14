import { doubleCommand, screenshot } from './screenshot.js'
import { studioRestart } from './restart.js'
import { releaseNotice } from './release.js'
import { fullscreenControl } from './fullscreen.js'
import { doubleEnter, voiceLevel } from './composer.js'
import { liveDictation } from './dictation.js'
import { phoneDesk } from './phone.js'
import { changeLog } from './changelog.js'
import { steer } from './steer.js'
import { activityPanel } from './activity.js'
import { Press } from './engine/press.js'
import { instruments, feed, status } from './instruments.js'
import { walk } from './walk.js'
import { wings, places, registerProjects, home, iconFor } from './layout.js'
import { orderDesk } from '../../factory/src/orders.js'
import { local } from '../../factory/src/ledger.js'

const el = (id) => document.getElementById(id)
const canvas = el('land'),
  menu = el('book')
const embedded = window.parent !== window
document.body.classList.toggle('embedded', embedded)
fullscreenControl()
async function start() {
  const [sky, mineral, annex, wool, lounge, contact] = [
    'dawn',
    'mineral',
    'annex',
    'wool',
    'lounge',
    'contact',
  ].map((file) => {
    const img = new Image()
    img.src = './' + file + '.webp'
    return img
  })
  const display = instruments()
  const player = walk(canvas, () => update())
  let openSteer
  const activity = activityPanel(
    (id) => places.find((r) => project(r)?.id === id),
    () => player.room,
    () => catalog.refresh(true),
    (job, title, icon) => {
      if (menu.open) menu.close()
      openSteer(job, title, icon)
    },
  )
  const log = changeLog((id) => places.find((r) => project(r)?.id === id))
  el('projectLog').onclick = () => {
    const id = project(player.room || home)?.id
    el('finishOrder').click()
    el('rooms').click()
    if (menu.open) log.show(id)
  }
  const remote = local ? null : phoneDesk((state) => catalog.fromMac(state))
  let drafts
  const preview = el('screenshot')
  const thumbnail = preview.querySelector('img')
  let capture, loaded = false
  doubleCommand(() => {
    if (loaded && capture && !menu.open && !document.hidden && visible && !view.gl.isContextLost())
      capture(player.room ? undefined : home, () => {
        view.render(elapsed, player.pose)
        return screenshot(canvas)
      })
  })
  doubleEnter(el('request'), el('submitOrder'))
  const desk = orderDesk({
    studioStatus: studioRestart(remote),
    effort: el('effort'),
    steer,
    bindScreenshot(take, remove) {
      capture = take
      preview.onclick = remove
    },
    showScreenshot(url, sending) {
      preview.hidden = !url
      preview.disabled = sending
      if (!url) thumbnail.removeAttribute('src')
      else if (thumbnail.src !== url) thumbnail.src = url
    },
    bindSteer(open) {
      openSteer = open
    },
    bindDrafts(map) {
      drafts = map
    },
    remote,
    level: voiceLevel,
    onReceipt: (job) => log.update([job]),
    activity(next, ready, online, jobs) {
      const connected = online !== false && next !== null
      log.update(jobs || [], connected)
      display.history.update(jobs, connected)
      activity.update(next, jobs)
      display.setActivity(next)
    },
    world: 'mirage',
    exteriorId: home.id,
    playtest() {
      document.querySelector('#title span').textContent = 'KITCHEN  /  PLAYTEST'
      document.querySelector('#book>span').textContent =
        'PLAYTEST  /  SAMPLE DATA'
      el('dashboard').href = el('liveStudio').href
      el('dashboard').textContent = el('liveStudio').textContent
      el('liveStudio').hidden = false
      el('submitOrder').hidden = true
    },
    releaseMouse: player.pauseForComposer,
    sound: { letter() {} },
  })
  liveDictation(remote)
  const catalog = feed((data) => {
    const count = wings.length
    if (registerProjects(data.apps)) wings.slice(count).forEach(destination)
    display.draw(data)
    update()
  })
  const project = (r) =>
    r?.platform === 'world'
      ? r
      : catalog.state.apps.find((a) => a.id === r?.id)
  function label(r) {
    return r.platform === 'world' ? r.label : status(catalog.state, project(r))
  }
  function update() {
    const room = player.room
    activity.render()
    display.refreshRoom(room)
    const app = project(room)
    desk(room?.platform === 'world' || catalog.state.online ? app : null)
    el('signal').textContent = room ? room.name + '  ·  ' + label(room) : ''
    for (const r of places) {
      const info = el('status' + r.i)
      if (info) {
        info.textContent = label(r)
        info.previousElementSibling.textContent = r.name
        const mark = info.parentElement.firstElementChild
        const src = iconFor(r, project(r))
        if (mark.getAttribute('src') !== src) mark.src = src
      }
    }
  }
  function destination(r) {
    const b = document.createElement('button')
    const mark = document.createElement('img'),
      title = document.createElement('strong'),
      sub = document.createElement('small')
    mark.alt = ''
    mark.src = iconFor(r, project(r))
    title.textContent = r ? r.name : 'Step outside'
    sub.textContent = r ? label(r) : 'Return to the salt flat'
    if (r) sub.id = 'status' + r.i
    b.append(mark, title, sub)
    b.onclick = () => {
      menu.close()
      player.visit(r)
      canvas.focus({ preventScroll: true })
    }
    el('places').append(b)
  }
  destination(null)
  wings.forEach(destination)
  el('rooms').onclick = () => {
    if (player.busy()) return
    player.release()
    const buttons = el('places').children
    buttons[0].hidden = !player.room
    for (let i = 0; i < buttons.length; i++)
      buttons[i].setAttribute(
        'aria-current',
        String((player.room?.i ?? -1) + 1 === i),
      )
    log.reset()
    menu.showModal()
  }
  // The dialog's close event can arrive after the player has already pressed C.
  menu.onclose = () => {
    if (!player.busy()) canvas.focus({ preventScroll: true })
  }
  menu.addEventListener('click', (e) => {
    if (e.target !== menu) return
    const rect = menu.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      menu.close()
  })
  el('dashboard').href = embedded ? '/kitchen/' : '/'
  el('dashboard').textContent = embedded ? 'Open full view ↗' : 'Back to Studio'
  await Promise.all(
    [sky, mineral, annex, wool, lounge, contact].map((i) =>
      i.decode(),
    ),
  )
  let view = Press(
    canvas,
    sky,
    display,
    mineral,
    annex,
    wool,
    lounge,
    contact,
  )
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const frameMs = 1000 / 60
  let previous = 0,
    due = 0,
    elapsed = 0,
    sampleTime = 0,
    samples = 0,
    stable = 0,
    force = true,
    visible = true
  new ResizeObserver(() => {
    view.resize(view.scale)
    force = true
  }).observe(canvas)
  new IntersectionObserver((items) => {
    visible = items[0].isIntersecting
  }).observe(canvas)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    player.release()
    el('load').hidden = false
    el('load').textContent = 'Restoring Mirage…'
  })
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      view = Press(
        canvas,
        sky,
        display,
        mineral,
        annex,
        wool,
        lounge,
        contact,
      )
      force = true
      el('load').hidden = true
    } catch (e) {
      error(e)
    }
  })
  // Measure sustained delivery in every view. A single slow frame (loading
  // a texture, for example) shouldn't make the whole world lose resolution.
  function adapt(dt) {
    sampleTime += dt
    samples++
    if (sampleTime < 2) return
    const rate = samples / sampleTime
    sampleTime = samples = 0
    stable = rate > 58 ? stable + 1 : 0
    if (rate < 54 && view.scale > 0.68)
      view.resize(Math.max(0.68, view.scale * 0.86))
    else if (stable >= 5 && view.scale < 1) {
      view.resize(Math.min(1, view.scale + 0.06))
      stable = 0
    }
  }
  let lastFrame = ''
  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden || !visible || view.gl.isContextLost()) {
      previous = due = sampleTime = samples = stable = 0
      return
    }
    // Keep one 60 Hz clock for the causeway, rooms and both menus. Carry
    // fractional time forward on fast displays, without rendering catch-up frames.
    if (now + 0.75 < due) return
    if (!due || now - due >= frameMs) due = now
    due += frameMs
    const dt = previous ? Math.min(0.075, (now - previous) / 1000) : 0
    previous = now
    const [x, z] = player.pose
    player.move(dt)
    const key =
      player.pose.join() +
      '/' +
      display.revision +
      '/' +
      '/' +
      display.cardRevision + '/' + display.history.revision
    if (reduced.matches && !force && key === lastFrame) return
    if (!reduced.matches) {
      elapsed += dt
      const [px, pz, , , height] = player.pose
      view.step(elapsed, px, pz, px - x, pz - z, height < 1.41)
      if (dt) adapt(dt)
    }
    view.render(elapsed, player.pose)
    force = false
    lastFrame = key
  }
  if (local)
    window.qa = {
      player,
      rooms: places,
      display,
      wings,
      get view() {
        return view
      },
      refresh: () => catalog.refresh(true),
    }
  releaseNotice(player, drafts)
  display.startFeeds(player, () => visible)
  loaded = true
  frame(performance.now())
  el('load').hidden = true
  document.body.classList.add('ready')
}
function error(e) {
  console.error(e)
  el('load').textContent =
    'Mirage needs WebGL 2 and its textures. Reload to try again.'
  el('load').hidden = false
  el('return').hidden = false
}
start().catch(error)
