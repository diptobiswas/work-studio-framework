import { local } from '../../factory/src/ledger.js'
import { seal } from './phone.js'

// An accepted envelope only means queued. Confirm delivery through the
// Mac's receipt for this message and target, even if the activity list moved.
export async function steer(job, text, requestKey, screenshot) {
  const { key, thread, id } = job
  const message = text.trim()
  if (!key || !thread || !requestKey || !message || message.length > 4000)
    throw Error('Check the thread and message.')
  const signal = AbortSignal.timeout(20000)
  async function call(url, data) {
    let response, result
    try {
      response = await fetch(url, {
        signal, cache: 'no-store', redirect: 'error',
        method: data ? 'POST' : 'GET',
        headers: {
          ...(local ? { 'X-Windpost': '1' } : { 'X-Mirage': '1' }),
          ...(data && { 'Content-Type': 'application/json' }),
        },
        body: data && JSON.stringify(data),
      })
      result = await response.json()
    } catch {
      throw Error('No confirmation. Retry unchanged to check this message.')
    }
    if (!response.ok) throw Error(result?.error || 'Could not send this message.')
    return result
  }
  if (local) {
    const result = await call('/windpost/steer', {
      key, thread, message, screenshot, request: requestKey,
    })
    if (result?.ok !== true) throw Error('Codex did not confirm the message.')
    return result
  }
  const url = '/api/mirage'
  const state = await call(url)
  if (!state.online || !state.publicKey) throw Error('Your Mac is offline.')
  const sealed = await seal({
    kind: 'steer', id, key: requestKey, target: key, thread, message, screenshot,
  }, state.publicKey)
  await call(url, { ...sealed, steer: key })
  const query = new URLSearchParams({ receipt: requestKey, steer: key })
  while (!signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 450))
    const result = await call(url + '?' + query)
    if (result?.ok === true) return result
  }
  throw Error('No confirmation. Retry unchanged to check this message.')
}
