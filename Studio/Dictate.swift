// Local Factory speech input. Read 16 kHz mono signed PCM, never save a recording.
import Foundation
import AVFAudio
import Speech

let locale = Locale(identifier: "en_US")
guard await SpeechTranscriber.installedLocales.contains(where: { $0.identifier == locale.identifier }) else {exit(2)}
let module = SpeechTranscriber(locale: locale, preset: .transcription)
let analyzer = SpeechAnalyzer(modules: [module])
let input = FileHandle.standardInput.readDataToEndOfFile()
guard !input.isEmpty, input.count <= 1_920_000, input.count.isMultiple(of: 2),
      let source = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: false),
      let desired = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [module]),
      let samples = AVAudioPCMBuffer(pcmFormat: source, frameCapacity: AVAudioFrameCount(input.count / 2)),
      let converter = AVAudioConverter(from: source, to: desired),
      let converted = AVAudioPCMBuffer(pcmFormat: desired, frameCapacity: AVAudioFrameCount(desired.sampleRate * Double(input.count) / 32000) + 1024)
else {exit(3)}
samples.frameLength = samples.frameCapacity
input.copyBytes(to: UnsafeMutableRawBufferPointer(start: samples.int16ChannelData![0], count: input.count))
final class Feed: @unchecked Sendable {
    var next: AVAudioPCMBuffer?
    init(_ buffer: AVAudioPCMBuffer) { next = buffer }
}
let feed = Feed(samples)
let result = converter.convert(to: converted, error: nil) { _, status in
    defer { feed.next = nil }
    status.pointee = feed.next == nil ? .endOfStream : .haveData
    return feed.next
}
guard result != .error else {exit(4)}
let stream = AsyncStream<AnalyzerInput> { continuation in
    continuation.yield(AnalyzerInput(buffer: converted))
    continuation.finish()
}
let output = Task {
    for try await line in module.results {
        if line.isFinal { print(String(line.text.characters)) }
    }
}
try await analyzer.start(inputSequence: stream)
try await analyzer.finalizeAndFinishThroughEndOfInput()
try await output.value
