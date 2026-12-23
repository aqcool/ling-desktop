import AVFoundation
import ExpoModulesCore
import Speech

// All capture transitions run on the main queue. A late callback must never finish a newer draft.
final class Dictation {
  private var pending: Promise?
  private var generation = 0
  private var recognizer: SFSpeechRecognizer?
  private var task: SFSpeechRecognitionTask?
  private var engine: AVAudioEngine?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var audioActive = false
  private var partial = ""

  func start(language: String, promise: Promise) {
    cancel()
    let id = generation
    pending = promise
    SFSpeechRecognizer.requestAuthorization { [weak self] status in
      DispatchQueue.main.async {
        guard let self, self.generation == id else { return }
        guard status == .authorized else { self.finish("denied"); return }
        AVAudioSession.sharedInstance().requestRecordPermission { [weak self] granted in
          DispatchQueue.main.async {
            guard let self, self.generation == id else { return }
            guard granted else { self.finish("denied"); return }
            self.record(language: language, id: id)
          }
        }
      }
    }
  }

  private func record(language: String, id: Int) {
    let locale = language.isEmpty ? Locale.current : Locale(identifier: language)
    guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable else {
      finish("unavailable")
      return
    }
    self.recognizer = recognizer
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.record, mode: .measurement)
      audioActive = true
      try session.setActive(true)
      let engine = AVAudioEngine()
      let input = engine.inputNode
      let format = input.outputFormat(forBus: 0)
      guard format.sampleRate > 0, format.channelCount > 0 else { finish("unavailable"); return }
      let request = SFSpeechAudioBufferRecognitionRequest()
      request.shouldReportPartialResults = true
      if recognizer.supportsOnDeviceRecognition { request.requiresOnDeviceRecognition = true }
      self.request = request
      input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
      self.engine = engine
      task = recognizer.recognitionTask(with: request) { [weak self] result, error in
        let text = result?.bestTranscription.formattedString
        let final = result?.isFinal == true
        DispatchQueue.main.async {
          guard let self, self.generation == id else { return }
          if let text { self.partial = text }
          if final { self.finish("ok", self.partial) }
          else if error != nil { self.finish(self.partial.isEmpty ? "failed" : "partial", self.partial) }
        }
      }
      engine.prepare()
      try engine.start()
      DispatchQueue.main.asyncAfter(deadline: .now() + 55) { [weak self] in
        if self?.generation == id && self?.engine != nil { self?.stop() }
      }
    } catch { finish("failed") }
  }

  private func stopAudio() {
    engine?.stop()
    engine?.inputNode.removeTap(onBus: 0)
    engine = nil
    request?.endAudio()
    request = nil
    if audioActive {
      let session = AVAudioSession.sharedInstance()
      try? session.setActive(false, options: .notifyOthersOnDeactivation)
      try? session.setCategory(.ambient)
      audioActive = false
    }
  }

  func stop() {
    guard engine != nil else { cancel(); return }
    let id = generation
    stopAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
      guard let self, self.generation == id else { return }
      self.finish(self.partial.isEmpty ? "failed" : "partial", self.partial)
    }
  }

  func cancel() { finish("cancelled") }

  private func finish(_ status: String, _ text: String = "") {
    generation += 1
    stopAudio()
    task?.cancel()
    task = nil
    recognizer = nil
    partial = ""
    pending?.resolve(["status": status, "text": text])
    pending = nil
  }
}
