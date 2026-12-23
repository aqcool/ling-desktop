import ExpoModulesCore
import NodeMobile
import UIKit
import UserNotifications
import AVFoundation

public final class LingEngineModule: Module {
  private let dictation = Dictation()
  private let reader = AVSpeechSynthesizer()

  public func definition() -> ModuleDefinition {
    Name("LingEngine")
    OnAppEntersBackground { self.dictation.cancel() }
    OnDestroy {
      let dictation = self.dictation
      DispatchQueue.main.async { dictation.cancel() }
    }
    AsyncFunction("dictate") { (language: String, promise: Promise) in
      self.reader.stopSpeaking(at: .immediate)
      self.dictation.start(language: language, promise: promise)
    }.runOnQueue(.main)
    AsyncFunction("finishDictation") { (cancel: Bool) in
      if cancel { self.dictation.cancel() } else { self.dictation.stop() }
    }.runOnQueue(.main)
    AsyncFunction("notifyExtension") { (title: String, body: String, tag: String, promise: Promise) in
      let center = UNUserNotificationCenter.current()
      center.getNotificationSettings { settings in
        guard [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus) else {
          promise.resolve(false)
          return
        }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        center.add(UNNotificationRequest(identifier: "extension." + tag, content: content, trigger: nil)) { error in
          promise.resolve(error == nil)
        }
      }
    }
    AsyncFunction("pushToken") { (prompt: Bool, promise: Promise) in
      DispatchQueue.main.async { LingPushSubscriber.register(prompt: prompt, promise: promise) }
    }
    AsyncFunction("setPushEnabled") { (enabled: Bool, promise: Promise) in
      DispatchQueue.main.async {
        if !enabled { LingPushSubscriber.disable() }
        promise.resolve(true)
      }
    }
    AsyncFunction("isSpeaking") { self.reader.isSpeaking }.runOnQueue(.main)
    AsyncFunction("speak") { (text: String, language: String, rate: Double, pitch: Double) -> Bool in
      self.reader.stopSpeaking(at: .immediate)
      guard !text.isEmpty else { return true }
      let utterance = AVSpeechUtterance(string: text)
      utterance.voice = AVSpeechSynthesisVoice(language: language)
      utterance.rate = min(AVSpeechUtteranceMaximumSpeechRate, max(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * Float(rate)))
      utterance.pitchMultiplier = min(2, max(0.5, Float(pitch)))
      self.reader.speak(utterance)
      return true
    }.runOnQueue(.main)
    Function("reading") { UserDefaults.standard.string(forKey: "Ling.reading") ?? "{}" }
    Function("saveReading") { (value: String) in
      UserDefaults.standard.set(value, forKey: "Ling.reading")
    }
    AsyncFunction("connectKey") { (path: String, submit: String, cancel: String, promise: Promise) in
      guard let presenter = self.appContext?.utilities?.currentViewController(),
            let request = Engine.shared.keyRequest(path) else {
        promise.resolve(-1)
        return
      }
      let provider = String(path.split(separator: "/")[2])
      let alert = UIAlertController(title: provider, message: "API Key", preferredStyle: .alert)
      alert.addTextField { field in
        field.isSecureTextEntry = true
        field.autocorrectionType = .no
        field.autocapitalizationType = .none
        field.textContentType = .oneTimeCode
      }
      alert.addAction(UIAlertAction(title: cancel, style: .cancel) { _ in promise.resolve(0) })
      alert.addAction(UIAlertAction(title: submit, style: .default) { [weak alert] _ in
        let key = alert?.textFields?.first?.text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        alert?.textFields?.first?.text = nil
        guard !key.isEmpty else { promise.resolve(0); return }
        var payload = request
        payload.httpBody = try? JSONSerialization.data(withJSONObject: ["key": key])
        let client = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
        client.dataTask(with: payload) { _, response, error in
          promise.resolve(error == nil ? ((response as? HTTPURLResponse)?.statusCode ?? -1) : -1)
        }.resume()
        client.finishTasksAndInvalidate()
      })
      presenter.present(alert, animated: true)
    }.runOnQueue(.main)
    AsyncFunction("start") { () throws -> String in
      try Engine.shared.start()
    }
  }
}

// The Node runtime outlives a Metro reload and may only start once per process.
private final class Engine: @unchecked Sendable {
  static let shared = Engine()
  private let lock = NSLock()
  private var channel: URL?
  private var connection: String?

  func keyRequest(_ path: String) -> URLRequest? {
    guard path.range(of: #"^/api/integration/[a-zA-Z0-9_-]+/connect/key$"#, options: .regularExpression) != nil,
          lock.try() else { return nil }
    defer { lock.unlock() }
    guard let connection,
          let info = try? JSONDecoder().decode(Handshake.self, from: Data(connection.utf8)),
          let url = URL(string: path, relativeTo: info.url)?.absoluteURL,
          url.scheme == "http", url.host == "127.0.0.1", url.port != nil else { return nil }
    var request = URLRequest(url: url, timeoutInterval: 30)
    request.httpMethod = "POST"
    request.httpShouldHandleCookies = false
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue(info.authorization, forHTTPHeaderField: "Authorization")
    request.setValue(info.workspace.addingPercentEncoding(withAllowedCharacters: .alphanumerics),
                     forHTTPHeaderField: "x-opencode-directory")
    return request
  }

  func start() throws -> String {
    lock.lock()
    defer { lock.unlock() }
    if let connection { return connection }
    let files = FileManager.default
    if channel == nil {
      guard let script = Bundle.main.path(forResource: "engine", ofType: "mjs", inDirectory: "LingRuntime.bundle")
      else { throw EngineFailure() }
      var home = try files.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        .appendingPathComponent("LingEngine", isDirectory: true)
      try files.createDirectory(at: home, withIntermediateDirectories: true)
      var flags = URLResourceValues()
      flags.isExcludedFromBackup = true
      try home.setResourceValues(flags)
      let ready = files.temporaryDirectory.appendingPathComponent(UUID().uuidString)
      channel = ready
      let pluginKeyPath = PluginVault.prepare(home: home)
      let args = ["node",script,home.path,ready.path,pluginKeyPath]
      let thread = Thread {
        defer {
          if !pluginKeyPath.isEmpty { try? FileManager.default.removeItem(atPath: pluginKeyPath) }
        }
        // libuv expects contiguous, writable argv storage with a null sentinel.
        var bytes = args.flatMap { Array($0.utf8CString) }
        bytes.withUnsafeMutableBufferPointer { buffer in
          var argv = [UnsafeMutablePointer<CChar>?]()
          var offset = 0
          for arg in args {
            argv.append(buffer.baseAddress?.advanced(by: offset))
            offset += arg.utf8.count + 1
          }
          argv.append(nil)
          _ = node_start(Int32(args.count), &argv)
        }
      }
      thread.stackSize = 8 * 1024 * 1024
      thread.start()
    }
    guard let channel else { throw EngineFailure() }
    for _ in 0..<600 {
      if files.fileExists(atPath: channel.path) {
        let result = try String(contentsOf: channel, encoding: .utf8)
        try files.removeItem(at: channel)
        connection = result
        return result
      }
      Thread.sleep(forTimeInterval: 0.05)
    }
    throw EngineFailure()
  }
}

private struct EngineFailure: Error {}


private struct Handshake: Decodable {
  let url: URL
  let authorization: String
  let workspace: String
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
  func urlSession(_ session: URLSession, task: URLSessionTask,
                  willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest,
                  completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }
}
