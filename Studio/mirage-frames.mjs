// Run only inside the isolated Mirage test server. The production renderer
// never reads back pixels, issues timer queries or drives the camera.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

async function sweep() {
  const { view, player, rooms } = window.qa
  const { gl, render } = view
  const driver = gl.getExtension('WEBGL_debug_renderer_info')
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const gpu = driver && gl.getParameter(driver.UNMASKED_RENDERER_WEBGL)
  const frames = 180
  const views = [
    'Causeway',
    'Shallows',
    'Landing',
    ...rooms.map((r) => r.name),
    'Maple',
  ]
  const intervals = [],
    queries = [],
    timings = []
  let first,
    previous,
    minScale = 1
  const startSize = [gl.drawingBufferWidth, gl.drawingBufferHeight]
  await new Promise((resolve, reject) => {
    let i = -60,
      origin
    const timeout = setTimeout(() => reject(Error('Frame sweep stalled')), 120000)
    view.render = (time, pose) => {
      const now = performance.now()
      if (i < 0) {
        render(time, pose)
        i++
        return
      }
      if (i === 0) first = now
      else intervals.push(now - previous)
      previous = now
      if (i === views.length * frames) {
        view.render = render
        render(time, pose)
        clearTimeout(timeout)
        resolve()
        return
      }
      const scene = Math.floor(i / frames)
      if (i % frames === 0) {
        let entered = true
        if (scene === 0) player.visit(null)
        else if (scene === 1) entered = player.go(-1, 6, 0.52, -0.16)
        else if (scene === 2) entered = player.go(0, 7, Math.PI, 0.09)
        else if (scene === views.length - 1) entered = player.go(1.45, 21.1, 3.66, 0.121)
        else {
          player.visit(rooms[scene - 3])
          entered = player.room?.name === views[scene]
        }
        if (!entered) {
          clearTimeout(timeout)
          view.render = render
          reject(Error('Unable to enter ' + views[scene]))
          return
        }
        origin = pose.slice()
      }
      const t = (i % frames) / frames
      pose[2] = origin[2] + 0.88 * Math.sin(2 * Math.PI * t)
      pose[3] = origin[3] + 0.11 * Math.sin(4 * Math.PI * t)
      if (scene < 2) {
        const z = pose[1]
        pose[1] = origin[1] - 3.6 * Math.sin(Math.PI * t) ** 2
        // Replay the same walking path on revisions before and after wakes.
        view.step?.(i / 60, pose[0], pose[1], 0, pose[1] - z, scene === 1)
      }
      minScale = Math.min(minScale, view.scale)
      if (timer) {
        const query = gl.createQuery()
        queries.push(query)
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
      }
      render(i / 60, pose)
      if (timer) gl.endQuery(timer.TIME_ELAPSED_EXT)
      i++
    }
  })
  // Poll after the last sample. An absent/disjoint timer isn't a zero.
  if (timer) {
    for (
      let i = 0;
      i < 16 && !gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE);
      i++
    )
      await new Promise(requestAnimationFrame)
    const valid = !gl.getParameter(timer.GPU_DISJOINT_EXT)
    const ready = valid && gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE)
    for (const query of queries) {
      if (ready) timings.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(query)
    }
  }
  const round = (n) => +n.toFixed(3)
  function summary(dt, costs) {
    const pct = (values, q) =>
      values.length
        ? round([...values].sort((a, b) => a - b)[Math.floor(q * values.length)])
        : null
    return {
      fps: round((1000 * dt.length) / dt.reduce((a, b) => a + b)),
      p95ms: pct(dt, 0.95),
      p99ms: pct(dt, 0.99),
      over25ms: dt.filter((x) => x > 25).length,
      gpuMedianMs: pct(costs, 0.5),
      gpuP95ms: pct(costs, 0.95),
    }
  }
  const slice = (arr, i) => arr.slice(i * frames, (i + 1) * frames)
  return {
    gpu,
    startSize,
    minScale,
    frames: intervals.length,
    durationMs: round(previous - first),
    gpuSamples: timings.length,
    error: gl.getError(),
    total: summary(intervals, timings),
    scenes: Object.fromEntries(
      views.map((name, i) => [name, summary(slice(intervals, i), slice(timings, i))]),
    ),
  }
}

export async function compareFrames(url) {
  const against = process.argv.find((a) => a.startsWith('--against='))?.slice(10)
  const original = new Map()
  if (against) {
    assert.match(against, /^[0-9a-f]{7,40}$/)
    for (const file of ['mirage.js', 'lounge.webp'])
      original.set(
        file,
        execFileSync(
          'git',
          ['-C', fileURLToPath(new URL('../sites/studio-brain/', import.meta.url)), 'show', against + ':./public/kitchen/' + file],
          { maxBuffer: 4 * 1024 * 1024 },
        ),
      )
  }
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  try {
    for (const phone of [false, true]) {
      const viewport = phone ? { width: 390, height: 844 } : { width: 2192, height: 1254 }
      const versions = against ? [against, 'working'] : ['working']
      // Alternate the order so one revision doesn't always get the cold run.
      if (phone !== process.argv.includes('--reverse')) versions.reverse()
      for (const version of versions) {
        const page = await browser.newPage({
          viewport,
          deviceScaleFactor: phone ? 2 : 1,
          hasTouch: phone,
          isMobile: phone,
          reducedMotion: 'no-preference',
        })
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        if (version === against)
          for (const [file, body] of original)
            await page.route('**/kitchen/' + file, (route) =>
              route.fulfill({
                body,
                contentType: file.endsWith('.js') ? 'application/javascript' : 'image/webp',
              }),
            )
        await page.goto(url)
        await page.waitForFunction(
          () =>
            window.qa?.display.revision > 0 && document.body.classList.contains('ready'),
        )
        const report = await page.evaluate(sweep)
        console.log(JSON.stringify({ version, viewport, ...report }))
        assert.deepEqual(errors, [])
        assert.equal(report.error, 0)
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
}
