// Track the release served by this origin independently of the Mac and Codex.
// Confirm each change twice to ignore stale edge responses during rollout.
export function watchRelease(show) {
  let loaded = document.querySelector('meta[name="studio-release"]')?.content
  let candidate, announced, timer, request
  let stopped = false
  async function check() {
    clearTimeout(timer)
    if (stopped || document.hidden || request) return
    request = new AbortController()
    try {
      const r = await fetch('/kitchen/release.json', {
        cache: 'no-store',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(4500)]),
      })
      if (!r.ok || r.redirected) return
      const { release } = await r.json()
      if (stopped || typeof release !== 'string' || !/^[a-f0-9-]{24,64}$/.test(release)) return
      loaded ||= release
      if (release === loaded) {
        candidate = undefined
        if (announced) show(null)
        announced = undefined
      } else if (release !== candidate) {
        candidate = release
      } else if (announced !== release) {
        announced = release
        show(release)
      }
    } catch {
      // A failed check never means an update is ready.
    } finally {
      request = null
      if (!stopped && !document.hidden)
        timer = setTimeout(check, candidate && !announced ? 900 : 8000)
    }
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  window.addEventListener('pageshow', check)
  check()
  return () => {
    stopped = true
    clearTimeout(timer)
    request?.abort()
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('online', check)
    window.removeEventListener('pageshow', check)
  }
}

export function releaseNotice(player, drafts) {
  const notice = document.getElementById('release')
  const key = 'mirage.refresh'
  try {
    const saved = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    const { pose, pending } = JSON.parse(saved || '{}')
    for (const [id, draft] of pending || []) drafts.set(id, draft)
    if (Array.isArray(pose) && pose.length === 4 && pose.every(Number.isFinite))
      player.go(...pose)
  } catch {}
  const later = document.getElementById('releaseLater')
  const refresh = document.getElementById('releaseRefresh')
  const toggle = document.getElementById('releaseToggle')
  function compact(value) {
    later.hidden = refresh.hidden = value
    toggle.hidden = !value
    notice.querySelector('span').hidden = value
  }
  later.onclick = () => compact(true)
  toggle.onclick = () => compact(false)
  refresh.onclick = () => {
    if (player.busy()) return
    const pending = [...drafts].filter(([, draft]) => draft.text || draft.screenshot)
    try {
      sessionStorage.setItem(key, JSON.stringify({ pose: player.pose.slice(0, 4), pending }))
    } catch {
      if (pending.length) {
        notice.querySelector('span').textContent = 'Finish your draft first'
        return
      }
    }
    const host = window.frameElement ? window.parent : window
    host.location.reload()
  }
  watchRelease((release) => {
    compact(false)
    notice.hidden = !release
  })
}
