import Foundation
import Security

enum PluginVault {
  private static let service = "com.aqcool.ling.mobile.plugin-vault"

  private static func key() -> Data? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: "master"
    ]
    var read = query
    read[kSecReturnData as String] = true
    read[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: CFTypeRef?
    let status = SecItemCopyMatching(read as CFDictionary, &result)
    if status == errSecSuccess {
      let data = result as? Data
      return data?.count == 32 ? data : nil
    }
    guard status == errSecItemNotFound else { return nil }

    var data = Data(count: 32)
    let generated = data.withUnsafeMutableBytes { bytes in
      guard let address = bytes.baseAddress else { return errSecParam }
      return SecRandomCopyBytes(kSecRandomDefault, bytes.count, address)
    }
    guard generated == errSecSuccess else { return nil }
    var add = query
    add[kSecValueData as String] = data
    add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    let stored = SecItemAdd(add as CFDictionary, nil)
    if stored == errSecDuplicateItem {
      return key()
    }
    return stored == errSecSuccess ? data : nil
  }

  static func prepare(home: URL) -> String {
    let startup = home.appendingPathComponent(".plugin-key-startup")
    let files = FileManager.default
    do {
      if files.fileExists(atPath: startup.path) { try files.removeItem(at: startup) }
      guard let data = key() else { return "" }
      try data.write(to: startup, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      try files.setAttributes([.posixPermissions: 0o600], ofItemAtPath: startup.path)
      return startup.path
    } catch {
      try? files.removeItem(at: startup)
      return ""
    }
  }
}
