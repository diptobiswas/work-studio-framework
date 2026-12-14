// A short, local amplitude history. Draw once per sample window, never on the
// world render loop. No audio buffers or identifiers are kept here.
const peaks = new Float32Array(33)
let previous = 0
let high = 0

export function voiceLevel(peak) {
  const now = performance.now()
  if (now - previous > 500) {
    peaks.fill(0)
    high = 0
  }
  high = Math.max(high, Math.min(1, peak || 0))
  if (now - previous < 65) return
  previous = now
  peaks.copyWithin(0, 1)
  peaks[peaks.length - 1] = high
  high = 0

  const canvas = document.getElementById('wave')
  const pen = canvas?.getContext('2d')
  if (!pen) return
  const { width, height } = canvas
  const step = width / peaks.length
  const mid = height / 2
  pen.clearRect(0, 0, width, height)
  pen.strokeStyle = '#ffac9c'
  pen.lineWidth = step * 0.55
  pen.lineCap = 'round'
  for (let i = 0; i < peaks.length; i++) {
    const x = step * (i + 0.5)
    const scale = Math.sqrt(peaks[i])
    const size = 0.5 + (mid - pen.lineWidth) * scale
    pen.beginPath()
    pen.globalAlpha = 0.45 + scale * 0.55
    pen.moveTo(x, mid - size)
    pen.lineTo(x, mid + size)
    pen.stroke()
  }
}

// Let the first Enter insert its normal newline. On a quick second tap,
// undo only that newline before using the same send action as the button.
export function doubleEnter(input, send) {
  let first
  const reset = () => { first = null }
  input.addEventListener('blur', reset)
  input.addEventListener('pointerdown', reset)
  input.addEventListener('compositionstart', reset)
  addEventListener('blur', reset)
  addEventListener('keydown', (event) => {
    const prior = first
    reset()
    if (event.target !== input || event.key !== 'Enter' || event.repeat ||
        event.isComposing || event.keyCode === 229 || event.metaKey ||
        event.ctrlKey || event.altKey || event.shiftKey || send.hidden ||
        send.disabled || input.selectionStart !== input.selectionEnd) return
    const at = input.selectionStart
    if (prior && event.timeStamp - prior.time <= 400 &&
        input.value === prior.expected && at === prior.cursor) {
      event.preventDefault()
      if (prior.inserted) {
        input.setRangeText('', at - 1, at, 'end')
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      send.click()
      return
    }
    const inserted = input.value.length < input.maxLength
    first = {
      time: event.timeStamp,
      inserted,
      cursor: at + Number(inserted),
      expected: inserted ? input.value.slice(0, at) + '\n' + input.value.slice(at) : input.value,
    }
  }, true)
}
