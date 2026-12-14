// Isolate each compile so edits to any imported module take effect, even as
// the main thread keeps serving the previous successful offline file.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { watch } from 'node:fs'
import { serve } from './package.mjs'
import { compileWorld } from './compiler.mjs'

if (!isMainThread) {
  const { folder, options } = workerData
  const start = performance.now()
  const { html, report } = await compileWorld(folder, options)
  parentPort.postMessage({
    html,
    report: { ...report, totalMs: Math.round(performance.now() - start) },
  })
}

export function develop(folder, options, port) {
  let active = false,
    queued = false,
    lastGood,
    timer
  let server
  function rebuild() {
    if (active) {
      queued = true
      return
    }
    active = true
    const worker = new Worker(new URL(import.meta.url), { workerData: { folder, options } })
    worker.on('message', ({ html, report }) => {
      lastGood = html
      console.log(JSON.stringify(report))
      if (!server) {
        server = serve(() => lastGood, port)
        server.once('error', () => watcher.close())
      } else console.log('Build ready. Refresh the preview.')
    })
    worker.on('error', (error) => {
      console.error(error.message)
      console.error(lastGood ? 'Keeping the last successful build.' : 'Waiting for a valid project.')
    })
    worker.on('exit', () => {
      active = false
      if (queued) {
        queued = false
        rebuild()
      }
    })
  }
  const watcher = watch(folder, { recursive: true }, (_, file) => {
    if (file && !/\.(?:mjs|js|json|obj|webp|jpe?g|png|glsl)$/i.test(file)) return
    clearTimeout(timer)
    timer = setTimeout(rebuild, 150)
  })
  watcher.on('error', (err) => {
    console.error(err.message)
    process.exitCode = 1
  })
  rebuild()
}
