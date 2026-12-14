// Expand the existing frame, keeping its renderer, room, camera and draft.
export async function enterMirage(
  target = document.querySelector('.mirage-view'),
) {
  if (!target) return
  if (
    target.requestFullscreen &&
    target.ownerDocument.fullscreenEnabled !== false
  ) {
    try {
      await target.requestFullscreen()
      return
    } catch {
      // Some browsers expose the API but only permit fullscreen video.
    }
  }
  target.classList.add('mirage-expanded')
  target.dispatchEvent(new Event('mirage-viewport'))
}

export function fullscreenControl() {
  const button = document.getElementById('fullscreen')
  const frame = window.frameElement
  const target = frame || document.documentElement
  const host = target.ownerDocument
  const expanded = () => target.classList.contains('mirage-expanded')
  const active = () => host.fullscreenElement === target || expanded()

  function sync() {
    const full = active()
    button.hidden = Boolean(frame) && !full
    button.title = full ? 'Exit fullscreen' : 'Enter fullscreen'
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', String(full))
  }
  function changed() {
    sync()
    if (
      !document.body.classList.contains('writing') &&
      !document.getElementById('book').open
    )
      document.getElementById('land').focus({ preventScroll: true })
  }
  function exit() {
    if (expanded()) {
      target.classList.remove('mirage-expanded')
      changed()
    } else if (host.fullscreenElement === target) {
      host.exitFullscreen().catch(sync)
    }
  }
  button.onclick = () => (active() ? exit() : enterMirage(target))
  target.addEventListener('fullscreenchange', changed)
  target.addEventListener('mirage-viewport', changed)
  window.addEventListener('keydown', (event) => {
    if (
      event.key !== 'Escape' ||
      document.pointerLockElement ||
      document.body.classList.contains('locked')
    )
      return
    if (
      document.getElementById('book').open ||
      document.body.classList.contains('writing')
    )
      return
    if (active()) exit()
  })
  sync()
}
