// Each prompt has a fresh content key. The private site stores only a sealed
// request until the Studio process that advertised this key acknowledges it.
function base64(bytes) {
  const data = new Uint8Array(bytes)
  let binary = ''
  for (let i = 0; i < data.length; i += 8192)
    binary += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(binary)
}
async function sessionKey(publicKey) {
  const rsa = await crypto.subtle.importKey(
    'spki',
    Uint8Array.from(atob(publicKey), (c) => c.charCodeAt(0)),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['wrapKey'],
  )
  const aes = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const wrapped = await crypto.subtle.wrapKey('raw', aes, rsa, 'RSA-OAEP')
  return { aes, iv, wrapped: base64(wrapped) }
}

export async function seal(body, publicKey) {
  const { aes, iv, wrapped } = await sessionKey(publicKey)
  const data = new TextEncoder().encode(
    JSON.stringify({ ...body, sent: Date.now() }),
  )
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, data)
  return {
    id: body.id,
    key: body.key,
    receiver: publicKey,
    ...(body.version === 'Mirage' && body.build === 'design' && { room: body.name }),
    iv: base64(iv),
    cipher: base64(cipher),
    wrapped,
  }
}

// Audio is independent of the Codex job queue. Only the tab that recorded
// this clip can read the encrypted reply. Start Codex is always a separate tap.
const unbase64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
export async function sealVoice(samples, publicKey, mode) {
  const { aes, iv, wrapped } = await sessionKey(publicKey)
  const key = crypto.randomUUID(),
    sent = Date.now()
  const params = (direction, nonce) => ({
    name: 'AES-GCM',
    iv: nonce,
    additionalData: new TextEncoder().encode(
      ['mirage-voice', direction, key, mode, sent].join('/'),
    ),
  })
  const body = await crypto.subtle.encrypt(params('pcm', iv), aes, samples)
  const header = JSON.stringify({ key, sent, mode, wrapped, iv: base64(iv) })
  async function open(reply) {
    if (reply.key !== key) throw Error()
    const data = await crypto.subtle.decrypt(
      params('text', unbase64(reply.iv)),
      aes,
      unbase64(reply.cipher),
    )
    return JSON.parse(new TextDecoder().decode(data))
  }
  return { body, header, key, open }
}

// On iOS the keyboard can shrink the visual viewport while the embedded
// world keeps its full height. Lift only the composer, leaving the camera alone.
function fitComposer() {
  const frame = window.frameElement
  const host = frame?.ownerDocument.defaultView || window
  const viewport = host.visualViewport
  if (!viewport || !matchMedia('(pointer: coarse)').matches) return
  const desk = document.getElementById('desk')
  function fit() {
    const top = frame?.getBoundingClientRect().top || 0
    const upper = Math.max(0, viewport.offsetTop - top)
    const lower = Math.min(
      innerHeight,
      viewport.offsetTop + viewport.height - top,
    )
    desk.style.setProperty('--covered', Math.max(0, innerHeight - lower) + 'px')
    desk.style.setProperty('--visible', Math.max(0, lower - upper) + 'px')
  }
  const events = [
    [viewport, 'resize'],
    [viewport, 'scroll'],
    [host, 'scroll'],
    [window, 'resize'],
    [desk, 'focusin'],
  ]
  for (const [target, type] of events) target.addEventListener(type, fit)
  // The dashboard keeps running after its iframe is removed.
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted)
      for (const [target, type] of events) target.removeEventListener(type, fit)
  })
}

export function phoneDesk(update) {
  fitComposer()
  let state,
    listening,
    retryStreamAt = 0
  const waiting = new Map()
  function receive(next) {
    state = next
    update(next)
    if (listening && state) {
      const result = state.voiceResults?.find(
        (row) => row.key === listening.key,
      )
      if (result) listening.done(result)
    }
    if (!state || !waiting.size) return
    for (const row of [...state.jobs, ...(state.errors || [])])
      waiting.get(row.key)?.(row)
  }
  return {
    receive,
    url: '/api/mirage',
    async subscribe(signal, update) {
      if (Date.now() < retryStreamAt) return false
      // A buffering proxy must not turn the live feed into a stale batch.
      const connection = new AbortController()
      let timer
      const arm = () => {
        clearTimeout(timer)
        timer = setTimeout(() => connection.abort(), 3500)
      }
      arm()
      try {
        const r = await fetch(this.url, {
          headers: { ...this.headers, Accept: 'text/event-stream' },
          cache: 'no-store',
          signal: AbortSignal.any([signal, connection.signal]),
        })
        if (
          !r.ok ||
          !r.headers.get('content-type')?.startsWith('text/event-stream')
        )
          throw Error()
        const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = '',
          received = false
        while (!signal.aborted) {
          const { done, value } = await reader.read()
          if (done) break
          arm()
          const events = (buffer + value).split('\n\n')
          buffer = events.pop()
          for (const event of events) {
            if (!event.startsWith('data: ')) continue
            update(JSON.parse(event.slice(6)))
            received = true
          }
        }
        if (!received) throw Error()
        return true
      } catch {
        if (!signal.aborted) retryStreamAt = Date.now() + 60000
        return false
      } finally {
        clearTimeout(timer)
        connection.abort()
      }
    },
    headers: { 'X-Mirage': '1' },
    encrypt: (body) => seal(body, state.publicKey),
    async transcribe(samples, mode, signal) {
      const { body, header, key, open } = await sealVoice(
        samples,
        state.publicKey,
        mode,
      )
      const options = { method: 'POST', redirect: 'error', cache: 'no-store' }
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(60000)])
      const r = await fetch(this.url, {
        ...options,
        signal: timeout,
        headers: {
          ...this.headers,
          'Content-Type': 'application/octet-stream',
          'X-Mirage-Voice': header,
        },
        body,
      })
      if (!r.ok)
        throw Object.assign(Error(), { publicMessage: (await r.json()).error })
      const reply = await new Promise((resolve) => {
        const cancel = () => {
          fetch(this.url, {
            ...options,
            headers: { ...this.headers, 'X-Mirage-Cancel': key },
          }).catch(() => {})
          done(null)
        }
        function done(value) {
          timeout.removeEventListener('abort', cancel)
          listening = null
          resolve(value)
        }
        listening = { key, done }
        if (timeout.aborted) return cancel()
        timeout.addEventListener('abort', cancel, { once: true })
        if (state) receive(state)
      })
      if (!reply)
        throw Object.assign(Error(), {
          publicMessage: 'No reply. Check your Mac connection.',
        })
      const result = await open(reply)
      if (result.error)
        throw Object.assign(Error(), { publicMessage: result.error })
      return result.text
    },
    confirm(key) {
      return new Promise((resolve) => {
        const timeout = setTimeout(() => done(null), 18000)
        function done(value) {
          clearTimeout(timeout)
          waiting.delete(key)
          resolve(value)
        }
        waiting.set(key, done)
        if (state) receive(state)
      })
    },
  }
}
