import ExpoModulesCore
import UIKit
import UserNotifications

public final class LingPushSubscriber: ExpoAppDelegateSubscriber {
  private static var callback: Promise?
  private static var attempt = 0

  static func register(prompt: Bool, promise: Promise) {
    finish(["status": "failed"])
    let id = attempt
    callback = promise
    let center = UNUserNotificationCenter.current()
    center.getNotificationSettings { settings in
      DispatchQueue.main.async {
        guard id == attempt else { return }
        if settings.authorizationStatus == .notDetermined && prompt {
          center.requestAuthorization(options: [.alert, .sound, .badge]) { allowed, _ in
            DispatchQueue.main.async {
              guard id == attempt else { return }
              if allowed { subscribe(id) } else { finish(["status": "denied"]) }
            }
          }
        } else if [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus) {
          subscribe(id)
        } else {
          finish(["status": "denied"])
        }
      }
    }
  }

  private static func subscribe(_ id: Int) {
    UIApplication.shared.registerForRemoteNotifications()
    DispatchQueue.main.asyncAfter(deadline: .now() + 20) {
      if attempt == id { finish(["status": "failed"]) }
    }
  }

  static func disable() {
    finish(["status": "cancelled"])
    UIApplication.shared.unregisterForRemoteNotifications()
  }

  private static func finish(_ result: [String: String]) {
    attempt += 1
    callback?.resolve(result)
    callback = nil
  }

  public func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    guard let environment = Bundle.main.object(forInfoDictionaryKey: "LingPushEnvironment") as? String else {
      Self.finish(["status": "unavailable"])
      return
    }
    let token = deviceToken.map { String(format: "%02x", $0) }.joined()
    Self.finish(["status": "ok", "token": token, "environment": environment])
  }

  public func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    Self.finish(["status": "failed"])
  }

  public func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                          fetchCompletionHandler completion: @escaping (UIBackgroundFetchResult) -> Void) {
    guard let clear = userInfo["clear"] as? String else { completion(.noData); return }
    var limits = [String: Int64]()
    for item in clear.split(separator: ",") {
      guard let at = item.lastIndex(of: "@"), let cutoff = Int64(item[item.index(after: at)...]) else { continue }
      let tag = String(item[..<at])
      limits[tag] = max(limits[tag] ?? 0, cutoff)
    }
    let center = UNUserNotificationCenter.current()
    if let badge = userInfo["badge"] as? Int { center.setBadgeCount(badge, withCompletionHandler: nil) }
    center.getDeliveredNotifications { notifications in
      let expired = notifications.compactMap { notice -> String? in
        let data = notice.request.content.userInfo
        guard let tag = data["tag"] as? String, let limit = limits[tag],
              let nid = data["nid"] as? String, let id = Int64(nid), id <= limit else { return nil }
        return notice.request.identifier
      }
      center.removeDeliveredNotifications(withIdentifiers: expired)
      completion(expired.isEmpty ? .noData : .newData)
    }
  }
}
