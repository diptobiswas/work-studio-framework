// Only a new session from the Mac confirms a restart. A queued phone
// envelope, an offline interval or a successful POST cannot confirm one.
export function studioRestart(remote) {
  const el = id => document.getElementById(id)
  const notice = el('studioUpdate')
  const button = el('restartStudio')
  const action = el('restartNow')
  const later = el('restartLater')
  const status = el('restartStatus')
  let studio, pending, dismissed, timer, message = ''

  function draw() {
    const busy = studio?.busy
    const queued = pending?.queued
    button.hidden = !studio && !pending && !message
    button.disabled = action.disabled = !!pending || !studio || (busy && studio.queued === undefined)
    notice.hidden = !(message || (pending && !queued) ||
      ((queued || studio?.update) && dismissed !== (studio?.id || pending?.session)))
    action.hidden = !!pending || !!message
    later.hidden = !!pending && !queued
    later.textContent = message || queued ? 'Hide' : 'Later'
    const label = queued ? 'Restart queued' : pending ? 'Requesting restart…' : message
    if (status.textContent !== label) status.textContent = label
    status.hidden = !label
    const title = label || 'Mac update ready'
    if (el('restartLabel').textContent !== title) el('restartLabel').textContent = title
  }

  function finish(text) {
    clearTimeout(timer)
    pending = null
    message = text
    draw()
    timer = setTimeout(() => { message = ''; draw() }, 2500)
  }

  async function restart() {
    if (!studio || pending) return
    clearTimeout(timer)
    message = ''
    const body = { kind: 'restart', session: studio.id, id: 'kitchen', key: crypto.randomUUID() }
    dismissed = null
    pending = body
    draw()
    timer = setTimeout(() => finish('Restart unconfirmed'), 20000)
    try {
      const response = await fetch(remote?.url || '/windpost/orders', {
        method: 'POST',
        headers: { ...(remote?.headers || { 'X-Windpost': '1' }), 'Content-Type': 'application/json' },
        body: JSON.stringify(remote ? await remote.encrypt(body) : body),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      })
      if (pending === body && !response.ok) finish('Restart unavailable')
    } catch {
      // A local restart can close the connection before the response arrives.
    }
  }

  button.onclick = action.onclick = restart
  later.onclick = () => {
    dismissed = studio?.id || pending?.session
    message = ''
    draw()
  }
  return state => {
    studio = state?.studio
    if (pending && studio && studio.id !== pending.session) finish('Studio restarted')
    else if (studio?.queued) {
      // Repeated heartbeats must not keep the banner on screen.
      if (!pending?.queued) {
        clearTimeout(timer)
        pending = { session: studio.id, queued: true }
        timer = setTimeout(() => { dismissed = pending.session; draw() }, 2200)
      }
      draw()
    } else if (pending?.queued && studio) finish('Restart failed')
    else if (pending && state?.errors?.some(row => row.key === pending.key))
      finish('Restart unavailable')
    else draw()
  }
}
