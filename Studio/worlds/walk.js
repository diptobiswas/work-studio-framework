import { unpackVolumes } from './bake/volume.js'
import * as T from 'three'
import { connect } from 'world:adapter'
import { capture } from './engine/capture.js'
import { optics } from './optics.js'

const $ = (id) => document.getElementById(id)
const source = document.documentElement.cloneNode(true)
// A downloaded world must also work away from the Studio that hosted it.
source.querySelector('#studio-links')?.remove()
const data = JSON.parse($('settings').textContent)
const view = $('view'),
  panel = $('panel'),
  stick = $('stick')
const coarse = matchMedia('(pointer:coarse)').matches
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
const held = new Set()
const camera = new T.PerspectiveCamera(62, 1, 0.055, 280)
camera.rotation.order = 'YXZ'
let ctx,
  assets,
  environment,
  renderer,
  film,
  drag,
  thumb,
  audio,
  design = data.design
let dx = 0,
  dy = 0,
  clock = 0,
  last = 0,
  dirty = true

function released() {
  held.clear()
  drag = thumb = undefined
  dx = dy = 0
  stick.firstChild.style.transform = ''
}
function toggle(open) {
  released()
  if (open && document.pointerLockElement) document.exitPointerLock()
  panel.hidden = !open
  $('menu').hidden = open
  $('menu').setAttribute('aria-expanded', open)
  stick.hidden = open
  $('hint').hidden = true
  if (open) $('close').focus()
  else document.activeElement?.blur()
}
const adapter = connect({
  $,
  data,
  design,
  change(next) {
    design = next
    update()
  },
  refresh() {
    dirty = true
  },
  getContext() {
    return ctx
  },
})
$('menu').onclick = () => toggle(true)
$('close').onclick = () => toggle(false)
if (coarse) {
  $('hint').textContent = 'Use the stick to walk  ·  Drag to look'
  $('guide').textContent = $('hint').textContent
}
$('bounce').checked = design.bounce
$('bounce').onchange = () => {
  design.bounce = $('bounce').checked
  if (ctx) ctx.indirect.value = Number(design.bounce)
  dirty = true
}
$('sound').onchange = async () => {
  if (!audio) {
    audio = new AudioContext()
    const b = audio.createBuffer(1, audio.sampleRate * 7, audio.sampleRate)
    const a = b.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
    const noise = audio.createBufferSource()
    noise.buffer = b
    noise.loop = true
    const low = audio.createBiquadFilter()
    low.frequency.value = 560
    const wave = audio.createOscillator()
    wave.frequency.value = 0.115
    const gain = audio.createGain()
    gain.gain.value = 0.064
    const tide = audio.createGain()
    tide.gain.value = 0.027
    wave.connect(tide).connect(gain.gain)
    noise.connect(low).connect(gain).connect(audio.destination)
    noise.start()
    wave.start()
  }
  if ($('sound').checked) await audio.resume()
  else await audio.suspend()
}
function download(full) {
  const a = document.createElement('a')
  source.querySelector('#settings').textContent = JSON.stringify({ ...data, design }).replaceAll(
    '<',
    '\\u003c',
  )
  const text = full
    ? '<!doctype html>\n' + source.outerHTML
    : JSON.stringify(adapter.recipe(design), null, 2) + '\n'
  a.download = adapter.basename(design) + (full ? '.html' : '.json')
  a.href = URL.createObjectURL(new Blob([text], { type: full ? 'text/html' : 'application/json' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
$('save').onclick = () => download(true)
$('recipe').onclick = () => download(false)
function look(x, y) {
  camera.rotation.y -= x * 0.003
  camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - y * 0.003, -1.36, 1.36)
  dirty = true
}
window.onkeydown = (e) => {
  if (e.code === 'Escape') {
    toggle(false)
    return
  }
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (e.code === 'KeyF' && !e.repeat) {
    toggle(panel.hidden)
    return
  }
  if (!panel.hidden) return
  if (e.code.startsWith('Arrow')) e.preventDefault()
  held.add(e.code)
  $('hint').hidden = true
}
window.onkeyup = (e) => held.delete(e.code)
window.onblur = released
view.ondblclick = async () => {
  if (!panel.hidden || coarse) return
  try {
    await view.requestPointerLock()
  } catch {
    released()
  }
}
document.onpointerlockchange = () => {
  $('menu').hidden = !!document.pointerLockElement || !panel.hidden
  released()
}
view.onpointerdown = (e) => {
  if (!panel.hidden) {
    toggle(false)
    return
  }
  if (document.pointerLockElement) return
  drag = e.pointerId
  view.setPointerCapture(e.pointerId)
  $('menu').hidden = true
  $('hint').hidden = true
}
view.onpointermove = (e) => {
  if (e.pointerId === drag) look(e.movementX, e.movementY)
}
document.onmousemove = (e) => {
  if (document.pointerLockElement === view) look(e.movementX, e.movementY)
}
view.onlostpointercapture = () => {
  drag = undefined
  $('menu').hidden = !panel.hidden || !!document.pointerLockElement
}
stick.onpointerdown = (e) => {
  thumb = e.pointerId
  stick.setPointerCapture(thumb)
  stick.onpointermove(e)
  $('hint').hidden = true
}
stick.onpointermove = (e) => {
  if (thumb !== e.pointerId) return
  const rect = stick.getBoundingClientRect()
  const x = e.clientX - rect.left - 47,
    y = e.clientY - rect.top - 47
  const length = Math.max(41, Math.hypot(x, y))
  dx = x / length
  dy = y / length
  stick.firstChild.style.transform = 'translate(' + dx * 27 + 'px,' + dy * 27 + 'px)'
}
stick.onlostpointercapture = () => {
  thumb = undefined
  dx = dy = 0
  stick.firstChild.style.transform = ''
}
function move(dt) {
  const key = (code) => Number(held.has(code))
  const u = dx + key('KeyD') - key('KeyA')
  const v = dy + key('KeyS') - key('KeyW')
  const yaw = key('ArrowRight') - key('ArrowLeft'),
    pitch = key('ArrowDown') - key('ArrowUp')
  if (yaw || pitch) look(yaw * dt * 560, pitch * dt * 460)
  if (!u && !v) return
  const step = (dt * 3.25) / Math.max(1, Math.hypot(u, v))
  const s = Math.sin(camera.rotation.y),
    c = Math.cos(camera.rotation.y)
  const pos = camera.position,
    x = pos.x + (c * u + s * v) * step,
    z = pos.z + (c * v - s * u) * step
  if (adapter.canWalk(ctx.map, x, pos.z)) pos.x = x
  if (adapter.canWalk(ctx.map, pos.x, z)) pos.z = z
  dirty = true
  const room = adapter.room(ctx.map, pos.x, pos.z)
  if (view.dataset.room !== room) view.dataset.room = room
}
function dispose() {
  if (!ctx) return
  const items = new Set()
  ctx.scene.traverse((o) => {
    if (o.isInstancedMesh) items.add(o)
    if (o.geometry) items.add(o.geometry)
    if (o.shadow) items.add(o.shadow)
    if (o.material) {
      items.add(o.material)
      if (o.material.map && !Object.values(assets).includes(o.material.map)) items.add(o.material.map)
    }
  })
  for (const item of items) if (!ctx.shared?.has(item)) item.dispose()
  ctx.water?.dispose()
  ctx.dispose?.()
  environment.dispose()
}
function update() {
  adapter.describe?.(design)
  if (!assets || !renderer) return
  const reset = !ctx || adapter.reset?.(ctx, design)
  dispose()
  ctx = adapter.assemble(data, design, assets)
  if (reset) {
    const [x, z] = ctx.map.spawn
    camera.position.set(x, ctx.map.eye ?? 1.61, z)
    camera.rotation.set(ctx.map.pitch ?? 0.025, ctx.map.yaw ?? 0, 0)
    view.dataset.room = adapter.room(ctx.map, x, z)
  }
  environment = capture(ctx, renderer)
  $('bounce').onchange()
  frameTime(performance.now())
}
function size() {
  const w = innerWidth,
    h = innerHeight
  camera.aspect = w / h
  camera.fov = coarse && w < h ? 76 : 61
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt((coarse ? 1150000 : 2300000) / (w * h))))
  renderer.setSize(w, h, false)
  film.resize()
  dirty = true
}
function frameTime(now) {
  const dt = Math.max(0, Math.min((now - last) * 0.001, 0.06))
  last = now
  if (panel.hidden) move(dt)
  if (!dirty && reduced.matches) return
  if (!reduced.matches) {
    clock += dt
    ctx.animate.forEach((f) => f(clock))
  }
  film.draw(ctx)
  dirty = false
}
function loop(now) {
  if (!document.hidden) frameTime(now)
  requestAnimationFrame(loop)
}
async function boot() {
  update()
  renderer = new T.WebGLRenderer({ canvas: view, alpha: false, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  film = optics(renderer, camera)
  window.onresize = size
  size()
  const [maps, volumes] = await Promise.all([adapter.load(), unpackVolumes(data.volumes)])
  assets = { ...maps, volumes }
  update()
  $('status').hidden = true
  view.dataset.ready = 'true'
  setTimeout(() => ($('hint').style.opacity = '0'), 5500)
  requestAnimationFrame(loop)
}
boot().catch((err) => {
  console.error(err)
  $('status').hidden = false
  $('status').textContent = 'The preview needs WebGL 2. You can still save the settings from the menu.'
  $('hint').hidden = true
})
