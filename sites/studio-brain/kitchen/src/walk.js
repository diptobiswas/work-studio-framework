import { start, legal, floor, inside } from './layout.js'

export function walk(canvas, arrive) {
  const body = document.body
  const menu = document.getElementById('book'),
    stick = document.getElementById('stick')
  const keys = new Set()
  const pose = [...start, 1.51]
  let room,
    drag,
    touch,
    mx = 0,
    mz = 0,
    requested,
    resumeLook = false,
    free = false,
    lastTouch = -1000
  const busy = () => menu.open || body.classList.contains('writing')
  const captured = () => document.pointerLockElement === canvas
  const active = () => captured() || free
  function reset() {
    keys.clear()
    drag = touch = null
    mx = mz = 0
    stick.firstElementChild.style.transform = ''
  }
  function release() {
    resumeLook = free = false
    requested = null
    if (captured()) document.exitPointerLock()
    body.classList.remove('locked')
    reset()
  }
  // C borrows the cursor. A normal drag or a touch session never opts in
  // to mouse look, even when the user clicks the same close button.
  function pauseForComposer() {
    const restore = active() || !!requested
    release()
    resumeLook = restore
  }
  const order = document.getElementById('order')
  new MutationObserver(() => {
    if (!order.hidden || !resumeLook) return
    resumeLook = false
    if (busy() || document.hidden || !document.hasFocus()) return
    // A lost project can close the sheet without a dismissal gesture.
    if (document.getElementById('write').hidden) return
    canvas.focus({ preventScroll: true })
    mouseLook()
  }).observe(order, { attributes: true, attributeFilter: ['hidden'] })
  const begin = () => body.classList.add('walking')
  function look(x, y) {
    if (busy() || (!x && !y)) return
    begin()
    pose[2] -= x * 0.0027
    pose[3] = Math.max(-1.46, Math.min(1.46, pose[3] - y * 0.0027))
  }
  canvas.addEventListener('dblclick', (e) => {
    if (
      e.button !== 0 ||
      active() ||
      requested ||
      performance.now() - lastTouch < 650 ||
      busy()
    )
      return
    mouseLook()
  })
  function mouseLook() {
    begin()
    // A rejected promise or timeout from a previous double-click may arrive
    // during the next request. Only that request's own fallback can finish it.
    function fallback() {
      if (requested !== fallback || busy() || captured()) return
      free = true
      requested = null
      body.classList.add('locked')
    }
    requested = fallback
    try {
      if (!canvas.requestPointerLock) return fallback()
      canvas.requestPointerLock()?.catch(fallback)
      setTimeout(fallback, 750)
    } catch {
      fallback()
    }
  }
  document.addEventListener('pointerlockchange', () => {
    if (captured()) {
      if (
        busy() ||
        (!requested && !free && !body.classList.contains('locked'))
      ) {
        document.exitPointerLock()
        return
      }
      requested = null
      free = false
    } else if (requested || free) {
      // A delayed unlock from opening C must not cancel the return to play.
      return
    }
    drag = null
    body.classList.toggle('locked', captured())
  })
  document.addEventListener('pointerlockerror', () => requested?.())
  document.addEventListener('mousemove', (e) => {
    if (active()) look(e.movementX, e.movementY)
  })
  canvas.onpointerdown = (e) => {
    if (e.pointerType === 'touch') lastTouch = performance.now()
    if (e.button !== 0 || active() || busy()) return
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  canvas.onpointermove = (e) => {
    if (active() || e.pointerId !== drag?.id || busy()) return
    look(e.clientX - drag.x, e.clientY - drag.y)
    drag.x = e.clientX
    drag.y = e.clientY
  }
  canvas.onlostpointercapture = (e) => {
    if (e.pointerId === drag?.id) drag = null
  }
  stick.onpointerdown = (e) => {
    if (busy()) return
    touch = e.pointerId
    stick.setPointerCapture(touch)
    stick.onpointermove(e)
  }
  stick.onpointermove = (e) => {
    if (e.pointerId !== touch) return
    const box = stick.getBoundingClientRect(),
      x = e.clientX - box.left - box.width / 2,
      y = e.clientY - box.top - box.height / 2
    const radius = Math.max(36, Math.hypot(x, y))
    mx = x / radius
    mz = y / radius
    stick.firstElementChild.style.transform =
      'translate(' + mx * 33 + 'px,' + mz * 33 + 'px)'
  }
  stick.onlostpointercapture = () => {
    mx = mz = 0
    touch = null
    stick.firstElementChild.style.transform = ''
  }
  window.addEventListener('keydown', (e) => {
    if (busy() || e.metaKey || e.altKey || e.ctrlKey) return
    if (e.code === 'Escape') {
      release()
      return
    }
    if (e.code === 'KeyF' && !e.repeat) {
      e.preventDefault()
      document.getElementById('rooms').click()
      return
    }
    if (
      /^(Key[WASD]|Arrow(Up|Down|Right|Left)|Shift(Left|Right))$/.test(e.code)
    ) {
      e.preventDefault()
      if (!e.repeat) keys.add(e.code)
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', (event) => {
    // The shared desk dispatches a synthetic blur just after releaseMouse.
    if (event.isTrusted || !order.hidden || !resumeLook) release()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release()
  })
  const key = (k) => Number(keys.has(k))
  function locate() {
    pose[4] = 1.51 + floor(pose[0], pose[1])
    const next = inside(pose[0], pose[1])
    if (room === next) return
    room = next
    body.classList.toggle('in-office', !!room)
    arrive(room)
  }
  function move(dt) {
    if (busy()) return
    const side = mx + key('KeyD') - key('KeyA')
    const ahead =
      key('KeyW') + key('ArrowUp') - key('KeyS') - key('ArrowDown') - mz
    look((key('ArrowRight') - key('ArrowLeft')) * dt * 606, 0)
    if (!ahead && !side) return
    begin()
    const distance =
      (dt * (key('ShiftLeft') || key('ShiftRight') ? 6.8 : 3.18)) /
      Math.max(1, Math.hypot(side, ahead))
    const c = Math.cos(pose[2]),
      s = Math.sin(pose[2])
    const steps = Math.ceil(distance / 0.075)
    for (let i = 0; i < steps; i++) {
      const x = pose[0] + ((side * c - ahead * s) * distance) / steps
      const z = pose[1] - ((ahead * c + side * s) * distance) / steps
      if (legal(x, pose[1])) pose[0] = x
      if (legal(pose[0], z)) pose[1] = z
    }
    locate()
  }
  function go(x, z, yaw, pitch) {
    if (!legal(x, z) || body.classList.contains('writing')) return false
    reset()
    pose.splice(0, 4, x, z, yaw, pitch)
    locate()
    return true
  }
  function visit(place) {
    if (place) {
      begin()
      go(
        ...place.at(
          place.platform !== 'world' &&
            canvas.clientWidth < canvas.clientHeight * 0.86
            ? -0.87
            : 0,
          -0.36,
        ),
        place.yaw,
        place.platform === 'world' ? 0.034 : -0.061,
      )
    } else {
      body.classList.remove('walking')
      go(...start)
    }
  }
  return {
    pose,
    get room() {
      return room
    },
    release,
    pauseForComposer,
    move,
    visit,
    go,
    busy,
  }
}
