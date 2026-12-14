// Listen before the composer consumes keystrokes. A shortcut or pointer
// gesture cancels the pair, including Command-click and Command-Enter.
export function doubleCommand(capture) {
  let down, last
  function reset() {
    down = last = undefined
  }
  addEventListener('blur', reset)
  addEventListener('pointerdown', reset, true)
  addEventListener('keydown', (event) => {
    if (event.key !== 'Meta' || event.repeat || down || event.shiftKey ||
        event.altKey || event.ctrlKey || event.isComposing) return reset()
    down = event
  }, true)
  addEventListener('keyup', (event) => {
    if (event.key !== 'Meta' || !down || event.code !== down.code ||
        event.timeStamp - down.timeStamp > 300) return reset()
    down = undefined
    if (event.timeStamp - last <= 400) {
      reset()
      capture()
    } else last = event.timeStamp
  }, true)
}

// Copy immediately after rendering. WebGL can discard the drawing buffer
// on presentation. Never preserve or read it during ordinary navigation.
export function screenshot(canvas) {
  const copy = document.createElement('canvas')
  const pen = copy.getContext('2d')
  let scale = Math.min(1, 1440 / Math.max(canvas.width, canvas.height))
  for (let i = 0; i < 6; i++) {
    copy.width = Math.max(1, Math.round(canvas.width * scale))
    copy.height = Math.max(1, Math.round(canvas.height * scale))
    pen.drawImage(canvas, 0, 0, copy.width, copy.height)
    const url = copy.toDataURL('image/jpeg', 0.84)
    if (url.startsWith('data:image/jpeg;') && url.length <= 96000) return url
    scale *= 0.78
  }
  throw Error('Could not capture Mirage.')
}
