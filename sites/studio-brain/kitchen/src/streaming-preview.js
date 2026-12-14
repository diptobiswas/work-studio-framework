// Keep one recognizer worker warm between nearby takes. Only model data
// persists in its IndexedDB cache. Audio and partial words stay in memory.
let worker, ready, idle, active

function release() {
  clearTimeout(idle)
  worker?.terminate()
  worker = active = null
  ready = false
}

function startWorker() {
  const instance = new Worker('/kitchen/speech-worker.js')
  worker = instance
  function unavailable() {
    if (worker !== instance) return
    const session = active
    release()
    session?.fallback()
  }
  instance.onerror = unavailable
  instance.onmessage = ({ data }) => {
    if (worker !== instance || !data) return
    if (data.event === 'load') {
      if (!data.result) return unavailable()
      ready = true
      active?.begin()
    } else if (data.event === 'error' && !data.recognizerId) {
      unavailable()
    } else if (active && data.recognizerId === active.id) {
      if (data.event === 'error') return unavailable()
      active.update(data)
    }
  }
  instance.postMessage({ action: 'set', key: 'logLevel', value: -2 })
  instance.postMessage({ action: 'load', modelUrl: '/kitchen/english-015' })
}

export function streamingPreview(preview, fallback) {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return
  clearTimeout(idle)
  try {
    if (!worker) startWorker()
  } catch {
    release()
    return
  }
  const id = crypto.randomUUID()
  const sampleRate = 16000
  const frame = new Float32Array(1280) // 80 ms, independent of render frames
  const queue = []
  let used = 0, inFlight = 0, confirmed = '', shown = ''
  function post(action, data) {
    worker.postMessage({ action, recognizerId: id, sampleRate, data },
      data ? [data.buffer] : [])
  }
  function drain() {
    while (ready && queue.length && inFlight < 4) {
      post('audioChunk', queue.shift())
      inFlight++
    }
  }
  function begin() {
    post('create')
    drain()
  }
  function update({ event, result }) {
    inFlight--
    drain()
    if (event === 'result' && result.text)
      confirmed += (confirmed ? ' ' : '') + result.text.trim()
    const text = (confirmed + ' ' + (result.partial || '')).trim()
    if (text && text !== shown && (result.partial || result.text)) {
      shown = text
      preview(text)
    }
  }
  function close() {
    if (active?.id !== id) return
    active = null
    if (ready) post('remove')
    queue.length = 0
    idle = setTimeout(release, 90000)
  }
  function push(samples) {
    if (active?.id !== id) return
    for (let i = 0; i < samples.length; i++) {
      frame[used++] = samples[i] * 32767
      if (used !== frame.length) continue
      // Bound startup buffering on slow networks. Keep the encrypted
      // transcript running even if this device cannot keep up.
      if (queue.length >= 150) {
        close()
        fallback()
        return
      }
      queue.push(frame.slice())
      used = 0
      drain()
    }
  }
  active = { id, begin, update, fallback }
  if (ready) begin()
  return { push, close }
}
