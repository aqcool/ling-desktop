import AppKit
import Darwin

// LaunchServices owns this app's privacy grants. Only the enclosing Ling executable
// may supply requests, and neither executable nor worker paths come from the caller.
let bundle = Bundle.main
let directory = bundle.bundleURL.deletingLastPathComponent()
let executable = (bundle.object(forInfoDictionaryKey: "DevelopmentExecutable") as? String)
    ?? directory.deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("MacOS/ling").path
let mode = CommandLine.arguments.count == 3 ? CommandLine.arguments[2] : ""
guard mode == "--permissions" || CommandLine.arguments.count == 2 else { exit(1) }
let fd = socket(AF_UNIX, SOCK_STREAM, 0)
var address = sockaddr_un()
address.sun_family = sa_family_t(AF_UNIX)
let bytes = CommandLine.arguments[1].utf8CString
guard bytes.count <= MemoryLayout.size(ofValue: address.sun_path) else { exit(1) }
withUnsafeMutableBytes(of: &address.sun_path) { buffer in
    bytes.withUnsafeBytes { buffer.copyMemory(from: $0) }
}
let connected = withUnsafePointer(to: &address) {
    $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        connect(fd, $0, socklen_t(MemoryLayout<sockaddr_un>.size))
    }
}
var pid: pid_t = 0
var length = socklen_t(MemoryLayout.size(ofValue: pid))
var path = [CChar](repeating: 0, count: Int(MAXPATHLEN) * 4)
guard connected == 0, getsockopt(fd, SOL_LOCAL, LOCAL_PEERPID, &pid, &length) == 0,
      proc_pidpath(pid, &path, UInt32(path.count)) > 0,
      URL(fileURLWithPath: String(cString: path)).resolvingSymlinksInPath().path ==
        URL(fileURLWithPath: executable).resolvingSymlinksInPath().path else { exit(1) }

let channel = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
if mode == "--permissions" {
    let grants = ["accessibility": AXIsProcessTrusted(), "screen_recording": CGPreflightScreenCaptureAccess()]
    try channel.write(contentsOf: JSONSerialization.data(withJSONObject: grants))
    exit(0)
}
let child = Process()
child.standardInput = channel
child.standardOutput = channel
child.standardError = FileHandle.nullDevice
child.executableURL = URL(fileURLWithPath: executable)
child.arguments = [directory.appendingPathComponent("worker.mjs").path]
child.environment = ["ELECTRON_RUN_AS_NODE": "1", "HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin",
                     "TMPDIR": NSTemporaryDirectory()]
try child.run()
child.waitUntilExit()
