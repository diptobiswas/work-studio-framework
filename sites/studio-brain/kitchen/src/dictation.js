import { voiceLevel } from './composer.js'
import { streamingPreview } from './streaming-preview.js'

const rate = 16000
async function transcribe(pcm, provider, signal) {
  const response = await fetch('/windpost/dictate', {
    method: 'POST',
    redirect: 'error',
    headers: {
      'X-Windpost': '1',
      'Content-Type': 'application/octet-stream',
      'X-Mirage-Voice': provider,
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(40000)]),
    body: pcm,
  })
  const result = await response.json()
  if (!response.ok)
    throw Object.assign(Error(), { publicMessage: result.error })
  // The Mac prints each recognition result on its own line. These boundaries
  // can fall mid-sentence. Leave typed text and provider formatting untouched.
  const words = result.text?.trim() || ''
  return provider === 'mac' ? words.replace(/\s*\n\s*/g, ' ') : words
}

// The phone relay has a single encrypted reply slot. Keep capturing while
// it is busy and combine queued speech into the next clip, in order.
function liveClip(signal, preview, recognize, fail) {
  const pcm = new Int16Array(rate * 55)
  let length = 0,
    lastVoice = 0,
    words = '',
    pending,
    stopped = false,
    recognition,
    stream,
    heardLive = false

  function useWorker() {
    if (signal.aborted || stopped || stream) return
    stream = streamingPreview((text) => {
      if (signal.aborted || stopped) return
      heardLive = true
      preview(text)
    }, () => {
      heardLive = false
      stream = null
      if (!signal.aborted && !stopped && words) preview(words)
    })
    signal.addEventListener('abort', stopListening, { once: true })
  }

  // Use the existing mic track and an already available on-device recognizer.
  // Never start browser cloud speech or download a language pack.
  async function listen(track, project) {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Speech?.available || !('processLocally' in Speech.prototype)) return useWorker()
    try {
      const lang = 'en-US'
      const status = await Speech.available({
        langs: [lang],
        processLocally: true,
        quality: 'dictation',
      })
      if (signal.aborted || stopped) return
      if (status !== 'available' || !track) return useWorker()
      // A late recognizer would miss the start of the sentence.
      if (words || pending || length > rate / 4) return
      const engine = new Speech()
      engine.processLocally = true
      if (!engine.processLocally) return useWorker()
      engine.lang = lang
      if ('quality' in engine) engine.quality = 'dictation'
      engine.continuous = engine.interimResults = true
      if ('phrases' in engine && window.SpeechRecognitionPhrase) {
        const terms = [
          project,
          'Mirage',
          'Codex',
          'C menu',
          'mouse look',
          'pointer lock',
        ]
        engine.phrases = terms.map(
          (term) => new SpeechRecognitionPhrase(term, 4),
        )
      }
      engine.onresult = ({ results }) => {
        if (signal.aborted || recognition !== engine) return
        const lines = Array.from(results)
        const words = lines
          .map((line) => line[0].transcript.trim())
          .join(' ')
          .trim()
        if (stopped || !words) return
        heardLive = true
        preview(words)
      }
      engine.onerror = engine.onend = () => {
        if (recognition !== engine) return
        heardLive = false
        recognition = null
        if (!pending && !words && length < rate / 4) useWorker()
        if (!signal.aborted && !stopped && words) preview(words)
      }
      engine.start(track)
      recognition = engine
      signal.addEventListener('abort', stopListening, { once: true })
    } catch {
      useWorker()
    }
  }

  function stopListening() {
    stream?.close()
    stream = null
    const engine = recognition
    recognition = null
    heardLive = false
    engine?.abort()
  }

  function flush() {
    if (!lastVoice || pending || signal.aborted) return
    const clip = pcm.slice(0, Math.max(length, rate / 10))
    if (length < clip.length) clip.fill(0, length)
    length = lastVoice = 0
    pending = recognize(clip)
      .then((text) => {
        if (signal.aborted || !text?.trim()) return
        words += (words ? ' ' : '') + text.trim()
        if (!heardLive && !stopped) preview(words)
      })
      .catch((error) => {
        if (signal.aborted) return
        // A pause or background noise can yield an empty recognition.
        if (error.publicMessage?.startsWith('No speech detected')) return
        if (stopped) throw error
        fail(error)
      })
      .finally(() => {
        pending = null
      })
    return pending
  }

  function push(data) {
    if (stopped || signal.aborted) return
    stream?.push(data)
    let peak = 0
    for (const sample of data) peak = Math.max(peak, Math.abs(sample))
    voiceLevel(peak)
    // Keep a short lead-in during silence without sending empty clips.
    if (!lastVoice && length >= rate / 4) {
      pcm.copyWithin(0, length - rate / 8, length)
      length = rate / 8
    }
    if (length + data.length > pcm.length) {
      fail({ publicMessage: 'Transcription fell behind. Check the last words.' })
      return
    }
    for (const sample of data)
      pcm[length++] = Math.round(32767 * Math.max(-1, Math.min(1, sample)))
    if (peak > 0.008) lastVoice = length
    // Prefer a phrase break. For continuous speech aim for one relay part
    // (under 129 KB) and take even a short gap near the end of that window.
    const gap = length - lastVoice
    if ((!words && !heardLive && length >= rate * 1.5) ||
        length >= rate * 3.9 ||
        (length >= rate * 2 && gap >= rate * 0.06) ||
        (length >= rate && gap >= rate * 0.28)) flush()
  }

  async function finish() {
    stopped = true
    stopListening()
    await pending
    signal.throwIfAborted()
    await flush()
    return words
  }
  return { push, finish, listen }
}

export function liveDictation(remote) {
  const el = (id) => document.getElementById(id)
  const order = el('order'),
    input = el('request'),
    info = el('orderInfo')
  const speak = el('speak'),
    stop = el('stopVoice'),
    send = el('submitOrder')
  const limit = input.maxLength
  // Long dictation stays copyable and editable above the Codex request limit.
  function checkLimit() {
    if (input.value.length <= limit) return false
    info.textContent = 'Full transcript kept. Shorten to ' + limit + ' characters to send.'
    return true
  }
  send.addEventListener('click', (event) => {
    if (current || checkLimit()) event.stopImmediatePropagation()
  }, true)
  input.addEventListener('input', () => {
    if (!checkLimit() && info.textContent.startsWith('Full transcript kept.'))
      info.textContent = ''
  })
  let current

  function closeMic(session) {
    if (session.closed) return
    session.closed = true
    session.stream?.getTracks().forEach((t) => t.stop())
    if (session.node) {
      session.node.port.onmessage = null
      session.node.disconnect()
    }
    if (session.audio.state !== 'closed') session.audio.close().catch(() => {})
  }
  function done(session) {
    if (current !== session) return
    current = null
    session.controller.abort()
    closeMic(session)
    input.disabled = false
    stop.hidden = true
    send.hidden = false
    if (!input.value.trim()) send.disabled = true
    order.removeAttribute('data-dictating')
  }
  function cancel() {
    if (!current) return
    input.value = current.draft
    info.textContent = 'Recording cancelled.'
    done(current)
  }
  new MutationObserver(() => {
    if (order.hidden) cancel()
  }).observe(order, { attributes: true, attributeFilter: ['hidden'] })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancel()
  })
  window.addEventListener('pagehide', cancel)

  function failed(session, error) {
    if (session !== current) return
    if (input.value !== session.draft)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    info.textContent = error.publicMessage || 'Dictation interrupted. Check the last words.'
    done(session)
  }

  async function finish() {
    const session = current
    if (!session || stop.disabled) return
    stop.disabled = true
    info.textContent = 'Finishing the last words…'
    try {
      const result = session.clip.finish()
      closeMic(session)
      const words = await result
      if (session !== current) return
      if (words) session.show(words)
      if (input.value === session.draft) {
        info.textContent = 'No speech detected. Try again or type.'
      } else {
        input.dispatchEvent(new Event('input', { bubbles: true }))
        if (!checkLimit())
          info.textContent = 'Check the transcript and edit it before sending.'
      }
      done(session)
    } catch (error) {
      failed(session, error)
    }
  }
  stop.onclick = finish
  speak.onclick = async () => {
    if (current || speak.hidden || speak.disabled || order.hidden) return
    let audio
    try {
      // Some phone microphones require a graph at the hardware sample rate.
      audio = new AudioContext()
    } catch {
      info.textContent = 'Microphone unavailable. Try typing your request.'
      return
    }
    const draft = input.value
    const controller = new AbortController()
    const { signal } = controller
    function show(words) {
      const text = draft + (draft && !/\s$/.test(draft) ? ' ' : '') + words
      input.value = text
      input.scrollTop = input.scrollHeight
    }
    const session = {
      audio,
      draft,
      controller,
      show,
      provider: document.body.classList.contains('openai-voice')
        ? 'openai'
        : 'mac',
    }
    session.clip = liveClip(
      signal,
      (words) => {
        show(words)
        if (!stop.disabled) info.textContent = 'Live preview'
      },
      (pcm) => remote
        ? remote.transcribe(pcm, session.provider, signal)
        : transcribe(pcm, session.provider, signal),
      (error) => failed(session, error),
    )
    current = session
    input.disabled = true
    send.hidden = true
    order.setAttribute('data-dictating', session.provider)
    stop.hidden = false
    stop.disabled = true
    info.textContent = 'Allow microphone access to dictate.'
    try {
      await audio.resume()
      signal.throwIfAborted()
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          noiseSuppression: true,
          echoCancellation: true,
        },
        video: false,
      })
      if (signal.aborted) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      session.stream = stream
      await audio.audioWorklet.addModule('/factory/microphone.js')
      signal.throwIfAborted()
      const node = new AudioWorkletNode(audio, 'dictation')
      session.node = node
      // Average each 16 kHz sample window, carrying fractional windows
      // between worklet messages so long recordings stay in sync.
      const step = audio.sampleRate / rate
      let phase = 0, sum = 0
      node.port.onmessage = ({ data }) => {
        if (step === 1) return session.clip.push(data)
        const samples = new Float32Array(Math.ceil(data.length / step) + 1)
        let count = 0
        for (const sample of data) {
          let left = 1
          while (phase + left >= step) {
            const weight = step - phase
            samples[count++] = (sum + sample * weight) / step
            left -= weight
            phase = sum = 0
          }
          phase += left
          sum += sample * left
        }
        session.clip.push(samples.subarray(0, count))
      }
      stream.getAudioTracks()[0].onended = () => {
        if (current === session) finish()
      }
      const mute = audio.createGain()
      mute.gain.value = 0
      audio.createMediaStreamSource(stream).connect(node)
      node.connect(mute).connect(audio.destination)
      voiceLevel(0)
      stop.disabled = false
      info.textContent = 'Listening…'
      session.clip.listen(
        stream.getAudioTracks()[0],
        el('recipient').textContent,
      )
    } catch (error) {
      if (signal.aborted) return
      done(session)
      info.textContent =
        error.name === 'NotAllowedError'
          ? 'Allow microphone access, then tap Speak again.'
          : 'Dictation unavailable. Try again or type your request.'
    }
  }
}
