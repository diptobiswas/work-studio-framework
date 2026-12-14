// Batch samples in memory. The game only enables this processor during dictation.
class Dictation extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0][0]
    if (channel) this.port.postMessage(channel)
    return true
  }
}
registerProcessor('dictation', Dictation)
