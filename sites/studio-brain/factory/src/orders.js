import { local } from './ledger.js'
const el = (id) => document.getElementById(id)
const headers = { 'X-Windpost': '1' }
// Capture at the hardware rate. Some mobile microphones refuse to connect
// to a 16 kHz input graph. Resample once after Stop, off the rendering path.
async function capture(level, provider, remote, signal) {
  const audio = new AudioContext()
  let stream, node
  const chunks = []
  let length = 0
  function stop() {
    stream?.getTracks().forEach((t) => t.stop())
    node?.disconnect()
    if (node) node.port.onmessage = null
    audio.close().catch(() => {})
    signal.removeEventListener('abort', stop)
  }
  try {
    signal.addEventListener('abort', stop, { once: true })
    await audio.resume()
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
      video: false,
    })
    signal.throwIfAborted()
    await audio.audioWorklet.addModule('/factory/microphone.js')
    signal.throwIfAborted()
    node = new AudioWorkletNode(audio, 'dictation')
    node.port.onmessage = ({ data }) => {
      if (length >= audio.sampleRate * 60) return
      chunks.push(data)
      length += data.length
      if (level) {
        let peak = 0
        for (const value of data) peak = Math.max(peak, Math.abs(value))
        level(peak)
      }
    }
    const mute = audio.createGain()
    mute.gain.value = 0
    audio.createMediaStreamSource(stream).connect(node)
    node.connect(mute).connect(audio.destination)
    return {
      stop,
      provider,
      async finish(finishSignal) {
        stop()
        const seconds = Math.min(60, length / audio.sampleRate)
        if (seconds < 0.1)
          throw Object.assign(Error(), {
            publicMessage: 'Try a longer recording.',
          })
        const render = new OfflineAudioContext(
          1,
          Math.floor(16000 * seconds),
          16000,
        )
        const input = render.createBuffer(1, length, audio.sampleRate)
        let offset = 0
        for (const chunk of chunks) {
          input.copyToChannel(chunk, 0, offset)
          offset += chunk.length
        }
        const source = render.createBufferSource()
        source.buffer = input
        source.connect(render.destination)
        source.start()
        const samples = (await render.startRendering()).getChannelData(0)
        finishSignal.throwIfAborted()
        const pcm = Int16Array.from(samples, (s) =>
          Math.round(32767 * Math.max(-1, Math.min(1, s))),
        )
        if (remote) return remote.transcribe(pcm, provider, finishSignal)
        const r = await fetch('/windpost/dictate', {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/octet-stream',
            'X-Mirage-Voice': provider,
          },
          body: pcm,
          signal: AbortSignal.any([finishSignal, AbortSignal.timeout(40000)]),
        })
        const result = await r.json()
        if (!r.ok) throw Object.assign(Error(), { publicMessage: result.error })
        return result.text
      },
    }
  } catch (e) {
    stop()
    throw e
  }
}

export function orderDesk(ctx) {
  const displayName = ctx.displayName || ((name) => name)
  const write = el('write'),
    sheet = el('order'),
    input = el('request'),
    mic = el('speak'),
    send = el('submitOrder'),
    info = el('orderInfo'),
    ticket = el('receipt'),
    link = el('threadLink'),
    progress = el('progressText')
  const drafts = new Map(),
    jobs = new Map(),
    unconfirmed = new Map()
  const retry = el('recoverRequest')
  let app,
    session,
    directory,
    target,
    recording,
    speech,
    timer,
    sending = false,
    nonce,
    screenshot,
    available = false,
    preview = false,
    signedIn = true,
    provider = 'mac',
    voiceAvailable = true,
    generation = 0
  // Only a user-confirmed Studio refresh carries drafts across the reload.
  // Preserve the original idempotency key in case a send lost its reply.
  ctx.bindDrafts?.(drafts)
  const live = typeof ctx.activity === 'function'
  const remote = ctx.remote
  const endpoint = remote?.url || '/windpost/orders'
  const pollHeaders =
    remote?.headers ||
    (live ? { ...headers, 'X-Mirage-Activity': '1' } : headers)
  function message(text) {
    info.textContent = text
  }
  // Re-evaluate on room entry as well as every heartbeat. Keep the composer
  // editable during an update and do not send anything on reconnection.
  function readyToSend() {
    if (!live || preview) return signedIn
    const world = session?.version === 'Mirage' && session.build === 'design'
    const synced = !world || directory?.rooms?.some(
      (room) => room.id === session.id && room.name === session.name,
    )
    const status = screenshot && directory && directory.online !== false && !directory.screenshots
      ? 'Waiting for the Mac screenshot update…'
      : !directory
      ? 'Reconnecting to Studio…'
      : directory.online === false
        ? 'Mac offline. Open Studio on your Mac to send.'
        : !signedIn
          ? 'Sign in to Codex on your Mac to start work.'
          : !synced
            ? 'Waiting for this room to sync with your Mac…'
            : ''
    const connection = el('connection')
    connection.hidden = !status && !remote
    connection.classList.toggle('connected', !status)
    const label = status || 'Mac connected'
    if (connection.textContent !== label) connection.textContent = label
    return !status
  }
  function display() {
    ctx.showScreenshot?.(screenshot, sending)
    if (ctx.effort) {
      ctx.effort.disabled = sending
      el('macEffort').hidden = preview || !directory || directory.online === false || !!directory.effort
    }
    const projectId = session?.id || app?.id
    const job = target || jobs.get(projectId)
    const open = !!session
    const ready = readyToSend()
    if (retry) {
      const missed = [...unconfirmed.values()].find((b) => b.id === projectId)
      retry.hidden = !!target || !missed
      retry.disabled =
        !!input.value.trim() || !!screenshot || sending || !!speech || !!recording
      retry.onclick = () => {
        if (!missed || missed.id !== session?.id || retry.disabled) return
        unconfirmed.delete(missed.originalKey)
        screenshot = missed.screenshot
        if (ctx.effort) ctx.effort.value = missed.effort || 'medium'
        nonce = missed.key
        input.value = missed.request
        drafts.set(session.id, { key: nonce, text: input.value, screenshot, effort: ctx.effort?.value })
        message(
          missed.error ||
            'No confirmation. Retry unchanged to check this request.',
        )
        display()
      }
    }
    write.hidden = !available || !app || open
    if (app)
      el('changeLabel').textContent =
        !live && job?.state === 'working'
          ? displayName(app.name, app.platform) + ' · Working'
          : 'Change ' + displayName(app.name, app.platform)
    ticket.hidden = !job
    if (job) {
      progress.textContent =
        target && !target.steerable
          ? 'This turn is no longer available. You can copy your draft.'
          : job.step +
            (job.count ? ' · ' + job.count + ' steps' : '') +
            (job.warning ? ' · ' + job.warning : '')
      link.hidden = !job.thread
      if (job.thread) link.href = 'codex://threads/' + job.thread
    }
    mic.classList.toggle('recording', !!recording)
    mic.hidden = preview
    mic.disabled = sending || !!speech || (!voiceAvailable && !recording)
    document.body.classList.toggle(
      'openai-voice',
      (recording?.provider || provider) === 'openai',
    )
    input.readOnly = sending || !!speech || !!recording
    send.disabled =
      preview ||
      (target && !target.steerable) ||
      !ready ||
      input.readOnly ||
      !input.value.trim() ||
      (!live && job?.state === 'working')
    el('finishOrder').disabled = sending
  }
  let stream
  function accept(result) {
    available = true
    directory = result
    ctx.studioStatus?.(result)
    signedIn = result.ready !== false
    provider = live && result.voice === 'openai' ? 'openai' : 'mac'
    voiceAvailable = !remote || !!(result.online && result.voice)
    if (!preview && result.preview === true) ctx.playtest?.()
    preview = result.preview === true
    if (target && result.online !== false) {
      // Never follow the project's latest job when two threads run together.
      target = result.jobs.find(
        (j) => j.thread === target.thread && j.key === target.key,
      ) || { ...target, steerable: false }
    }
    remote?.receive(result)
    ctx.activity?.(result.activity, signedIn, result.online, result.jobs)
    for (const j of result.jobs) {
      if (j.thread || j.state !== 'failed') unconfirmed.delete(j.key)
      const old = jobs.get(j.id)
      if (!old || (old.state === 'queued' ? old.key === j.key : j.at >= old.at))
        jobs.set(j.id, j)
    }
    display()
  }
  async function poll() {
    clearTimeout(timer)
    stream?.abort()
    const seq = ++generation
    if (live && document.hidden) return
    let delay = 1500
    try {
      if (remote?.subscribe) {
        stream = new AbortController()
        const streamed = await remote.subscribe(stream.signal, (result) => {
          if (seq === generation) accept(result)
        })
        if (seq !== generation) return
        if (streamed) {
          timer = setTimeout(poll, 0)
          return
        }
      }
      const r = await fetch(endpoint, {
        headers: pollHeaders,
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      })
      if (seq !== generation) return
      if (r.status === 403 && !remote) {
        available = false
        display()
        return
      }
      if (!r.ok) throw Error()
      const result = await r.json()
      if (seq !== generation) return
      accept(result)
      if (remote) delay = 550
    } catch {
      if (seq !== generation) return
      if (live) {
        directory = null
        ctx.studioStatus?.(null)
        signedIn = false
        voiceAvailable = false
        remote?.receive(null)
        ctx.activity(null, false, remote ? false : undefined)
        display()
      }
      if (!ticket.hidden) progress.textContent = 'Reconnecting to Studio…'
    }
    clearTimeout(timer)
    timer = setTimeout(
      poll,
      (live && !preview) ||
        [...jobs.values()].some((j) => j.state === 'working')
        ? delay
        : 16000,
    )
  }
  if (local || remote) {
    poll()
    if (live) document.addEventListener('visibilitychange', poll)
  }
  function artwork(art, name, icon) {
    art.textContent = name[0]
    if (icon) {
      const image = new Image()
      image.alt = ''
      image.src = icon
      image.onerror = () => image.remove()
      art.append(image)
    }
  }
  ctx.bindSteer?.((job, title, icon) => {
    if (session || !available || !job.steerable || !ctx.steer) return
    target = job
    session = { id: 'steer/' + job.thread }
    const name = job.project || 'Codex'
    artwork(sheet.querySelector('.appArt'), name, icon)
    el('recipient').textContent = name + ' · Steer'
    el('reference').textContent = title
    input.placeholder = 'Send guidance to this running thread…'
    show()
  })
  ctx.bindScreenshot?.((fallback, take) => {
    if (!session) compose(app || fallback)
    if (!session || sending) return
    try {
      screenshot = take()
      changes()
    } catch {
      message('Could not capture this view. Try again.')
    }
  }, () => {
    if (!session || sending) return
    screenshot = undefined
    changes()
    input.focus({ preventScroll: true })
  })
  function compose(app) {
    if (session || !app || !available || el('book').open) return
    const { id, version, build } = app
    const name = displayName(app.name, app.platform)
    session = { id, name: app.name, version, build, object: 'office', world: ctx.world }
    const base = app.platform === 'world'
    const web = app.platform === 'web'
    el('recipient').textContent = live
      ? name
      : name +
        (base ? ' / World design' : web ? ' / Web update' : ' / App update')
    input.placeholder = base
      ? 'What should change in Mirage?'
      : 'What should change?'
    el('reference').textContent = base
      ? 'Mirage · World design'
      : web
        ? 'Web · ' + build + (version ? ' · v' + version : '')
        : 'iPhone · v' + version + ' · Build ' + build
    if (ctx.steer) artwork(sheet.querySelector('.appArt'), name, app.icon)
    show()
  }
  function show() {
    sheet.classList.toggle('steering', !!target)
    if (ctx.steer) {
      el('sendLabel').textContent = target ? 'Steer' : 'Start Codex'
      input.setAttribute(
        'aria-label',
        target ? 'Message this thread' : 'What should change?',
      )
    }
    ctx.releaseMouse?.()
    window.dispatchEvent(new Event('blur'))
    const draft = drafts.get(session.id)
    nonce = draft?.key || crypto.randomUUID()
    screenshot = draft?.screenshot
    if (ctx.effort) ctx.effort.value = draft?.effort || 'medium'
    input.value = draft?.text || ''
    sheet.hidden = false
    el('desk').scrollTop = 0
    document.body.classList.add('writing')
    message(preview ? 'Playtest · Sample data. Sending is disabled.' : '')
    display()
    input.focus({ preventScroll: true })
  }
  function changes() {
    if (target) message('')
    // A trailing newline from double Enter doesn't change the submitted
    // request. Keep its retry key after an unconfirmed delivery.
    const previous = drafts.get(session.id)
    if (ctx.world !== 'mirage' || !previous || previous.text.trim() !== input.value.trim() ||
        previous.screenshot !== screenshot || previous.effort !== ctx.effort?.value) nonce = crypto.randomUUID()
    drafts.set(session.id, { text: input.value, key: nonce, screenshot, effort: ctx.effort?.value })
    display()
  }
  function close() {
    if (sending || !session) return
    speech?.abort()
    speech = null
    recording?.stop()
    recording = null
    clearTimeout(stopTimer)
    el('micLabel').textContent = 'Speak'
    target = null
    screenshot = undefined
    session = null
    sheet.hidden = true
    document.body.classList.remove('writing')
    input.blur()
    el('desk').scrollTop = 0
    display()
  }
  let stopTimer
  async function speak() {
    if (!session || sending || speech || mic.disabled) return
    const controller = new AbortController()
    speech = controller
    const { signal } = controller
    display()
    try {
      if (!recording) {
        message('Allow microphone access to dictate.')
        const audio = await capture(ctx.level, provider, remote, signal)
        if (signal.aborted || document.hidden) {
          audio.stop()
          if (!signal.aborted) message('Recording cancelled.')
          return
        }
        recording = audio
        el('micLabel').textContent = 'Stop'
        ctx.level?.(0)
        message(
          live
            ? 'Listening · Stops after one minute'
            : 'Listening in English · Stops after one minute',
        )
        stopTimer = setTimeout(speak, 59000)
      } else {
        clearTimeout(stopTimer)
        const audio = recording
        recording = null
        el('micLabel').textContent = 'Speak'
        message(
          audio.provider === 'openai'
            ? 'Transcribing with OpenAI…'
            : remote
              ? 'Transcribing on your Mac…'
              : 'Transcribing on this Mac…',
        )
        display()
        const words = await audio.finish(signal)
        if (signal.aborted) return
        if (!words?.trim()) {
          message('No speech detected. Try again or type.')
          return
        }

        const combined = [input.value.trim(), words].filter(Boolean).join(' ')
        input.value = combined.slice(
          0,
          input.maxLength > 0 ? input.maxLength : 4000,
        )
        changes()
        message(
          combined.length > input.value.length
            ? 'Draft limit reached. Review the last line.'
            : 'Check the transcript and edit it before sending.',
        )
      }
    } catch (e) {
      if (!signal.aborted)
        message(
          e.publicMessage ||
            (e.name === 'NotAllowedError'
              ? 'Allow microphone access, then tap Speak again.'
              : 'Dictation unavailable. Try again or type your request.'),
        )
    } finally {
      if (speech === controller) {
        speech = null
        display()
      }
    }
  }
  async function submit() {
    if (!session || send.disabled || sending) return
    sending = true
    display()
    if (target) {
      message('Sending to Codex…')
      try {
        await ctx.steer(target, input.value.trim(), nonce, screenshot)
        screenshot = undefined
        drafts.delete(session.id)
        input.value = ''
        nonce = crypto.randomUUID()
        message('Sent to this thread.')
      } catch (error) {
        message(
          error.message ||
            'Delivery unconfirmed. Retry the same message to check.',
        )
      } finally {
        sending = false
        display()
      }
      return
    }
    message(remote ? 'Sending to your Mac…' : 'Starting Codex…')
    try {
      const body = { ...session, key: nonce, request: input.value.trim(), screenshot }
      if (ctx.effort && directory?.effort) body.effort = ctx.effort.value
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: {
          ...(remote?.headers || headers),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(remote ? await remote.encrypt(body) : body),
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })
      let result = await r.json()
      if (!r.ok) {
        if (result.job) jobs.set(result.job.id, result.job)
        // The authenticated Mac changed between the last frame and POST.
        // The queue refused this request. Preserve its text and retry key.
        if (['room_changed', 'mac_changed'].includes(result.code)) {
          directory = result.code === 'room_changed'
            ? { ...directory, rooms: directory?.rooms?.filter((room) => room.id !== body.id) }
            : null
          message('')
          poll()
          return
        }
        message(result.error || 'Studio could not start the thread.')
        return
      }
      if (remote) {
        // The encrypted envelope is queued. The next draft need not wait
        // for a Mac heartbeat. Match every delayed reply by its own UUID.
        const pending = {
          id: body.id,
          key: body.key,
          state: 'queued',
          step: 'Sent · Waiting for Mac',
        }
        jobs.set(body.id, pending)
        remote.confirm(body.key).then((reply) => {
          const failed =
            !reply || reply.error || (reply.state === 'failed' && !reply.thread)
          // Only restore a definite refusal. A timeout may still produce a
          // thread. Never replace a newer draft, recording or parallel send.
          const restored = reply?.code === 'room_changed' &&
            jobs.get(body.id) === pending &&
            body.version === 'Mirage' && body.build === 'design' &&
            !drafts.has(body.id) && (session?.id !== body.id ||
              (!input.value && !sending && !recording && !speech && !input.disabled))
          if (restored) {
            const key = crypto.randomUUID()
            drafts.set(body.id, { key, text: body.request, screenshot: body.screenshot, effort: body.effort })
            if (session?.id === body.id) {
              nonce = key
              screenshot = body.screenshot
              if (ctx.effort) ctx.effort.value = body.effort || 'medium'
              input.value = body.request
            }
          } else if (failed)
            unconfirmed.set(body.key, {
              ...body,
              originalKey: body.key,
              error: reply?.error || reply?.step,
              key: reply ? crypto.randomUUID() : body.key,
            })
          if (jobs.get(body.id) === pending)
            jobs.set(
              body.id,
              failed
                ? {
                    ...pending,
                    state: 'unknown',
                    at: 0,
                    step: restored ? 'Draft restored · ' + reply.error : 'Check delivery',
                  }
                : reply,
            )
          if (reply && !reply.error) ctx.onReceipt?.(reply)
          display()
        })
      } else {
        jobs.set(result.id, result)
        ctx.onReceipt?.(result)
      }
      if (result.state === 'failed' && !result.thread) {
        nonce = crypto.randomUUID()
        drafts.set(session.id, { key: nonce, text: input.value, screenshot, effort: ctx.effort?.value })
        message(result.step)
        return
      }
      screenshot = undefined
      drafts.delete(session.id)
      if (ctx.effort) ctx.effort.value = 'medium'
      input.value = ''
      nonce = crypto.randomUUID()
      message('')
      if (!live) input.blur()
      ctx.sound.letter()
      if (!remote) {
        clearTimeout(timer)
        generation++
        timer = setTimeout(poll, 350)
      }
    } catch {
      message('No confirmation. Retry the same text to check this request.')
    } finally {
      sending = false
      display()
    }
  }
  input.oninput = changes
  if (ctx.effort) ctx.effort.onchange = changes
  write.onclick = () => compose(app)
  mic.onclick = speak
  send.onclick = submit
  el('finishOrder').onclick = close
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (recording || speech)) close()
  })
  addEventListener('pagehide', () => recording?.stop())
  addEventListener(
    'keydown',
    (e) => {
      if (session) {
        e.stopImmediatePropagation()
        if (
          target &&
          (e.metaKey || e.ctrlKey) &&
          e.key === 'Enter' &&
          !e.isComposing &&
          !send.hidden
        ) {
          e.preventDefault()
          send.click()
        }
        if (e.code === 'Escape') {
          e.preventDefault()
          close()
        }
      } else if (
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.code === 'KeyC' &&
        !write.hidden
      ) {
        e.preventDefault()
        compose(app)
      }
    },
    true,
  )
  return (next) => {
    if (next === app) return
    if (session && !target && session.id !== (next?.id ?? ctx.exteriorId)) close()
    const changed = app?.id !== next?.id || app?.icon !== next?.icon
    app = next
    if (app && changed) {
      for (const art of document.querySelectorAll('.appArt')) {
        if (!target || !sheet.contains(art)) artwork(art, app.name, app.icon)
      }
    }
    display()
  }
}
