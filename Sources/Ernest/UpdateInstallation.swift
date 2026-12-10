import Darwin
import ErnestCore
import Foundation
import Security

struct UpdateInstallation: Sendable {
    let destination: URL
    let staging: URL
    var rollback = false

    private var replacement: URL { staging.appendingPathComponent("Ernest.app") }
    private var backup: URL { Self.backup(at: destination) }

    private static func backup(at destination: URL) -> URL {
        destination.deletingLastPathComponent().appendingPathComponent(".\(destination.lastPathComponent).previous")
    }

    static func previous(at destination: URL, identifier: String, before build: Int) -> (version: String, installation: Self)? {
        let destination = destination.resolvingSymlinksInPath()
        let installation = Self(destination: destination, staging: backup(at: destination), rollback: true)
        let app = installation.replacement
        guard app.resolvingSymlinksInPath().path == app.path,
              let bundle = Bundle(url: app), bundle.bundleIdentifier == identifier,
              let value = bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String,
              let previousBuild = Int(value), previousBuild < build,
              let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String else { return nil }
        return (version, installation)
    }

    static func prepare(archive: URL, update: AppUpdate, destination: URL, identifier: String) throws -> Self {
        guard destination.pathExtension == "app", !destination.path.contains("/AppTranslocation/") else {
            throw InstallationError.location
        }
        guard try GitHubUpdateFeed.checksum(of: archive) == update.sha256 else { throw UpdateError.checksum }
        let parent = destination.resolvingSymlinksInPath().deletingLastPathComponent()
        guard FileManager.default.isWritableFile(atPath: parent.path) else { throw InstallationError.location }
        let staging = parent.appendingPathComponent(".ernest-update-\(UUID().uuidString)")
        let installation = Self(destination: destination.resolvingSymlinksInPath(), staging: staging)
        try FileManager.default.createDirectory(at: staging, withIntermediateDirectories: false,
                                                attributes: [.posixPermissions: 0o700])
        do {
            try run("/usr/bin/ditto", ["-x", "-k", archive.path, staging.path])
            let app = installation.replacement
            guard app.resolvingSymlinksInPath().path == app.path,
                  let bundle = Bundle(url: app), bundle.bundleIdentifier == identifier,
                  bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String == String(update.build),
                  bundle.executableURL?.lastPathComponent == "Ernest" else { throw UpdateError.invalidApp }
            try run("/usr/bin/xattr", ["-dr", "com.apple.quarantine", app.path])
            try run("/usr/bin/codesign", ["--verify", "--strict", app.path])
            return installation
        } catch {
            installation.discard()
            throw error
        }
    }

    func replaceAndScheduleRelaunch() throws {
        if rollback {
            try Self.run("/usr/bin/xattr", ["-dr", "com.apple.quarantine", replacement.path])
            try Self.run("/usr/bin/codesign", ["--verify", "--strict", replacement.path])
        }
        try swap()
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/sh")
        process.arguments = ["-c", """
            while kill -0 "$1" 2>/dev/null; do /bin/sleep 0.1; done
            /usr/bin/open -a "$2"
            """, "ernest-relaunch", String(ProcessInfo.processInfo.processIdentifier), destination.path]
        do {
            try process.run()
        } catch {
            try swap()
            throw error
        }
        if rollback {
            try? FileManager.default.removeItem(at: staging)
        } else {
            let manager = FileManager.default
            if manager.fileExists(atPath: backup.path) { try? manager.removeItem(at: backup) }
            try? manager.moveItem(at: staging, to: backup)
        }
    }

    func discard() {
        if !rollback { try? FileManager.default.removeItem(at: staging) }
    }

    private func swap() throws {
        if renameatx_np(AT_FDCWD, replacement.path, AT_FDCWD, destination.path, UInt32(RENAME_SWAP)) != 0 {
            throw InstallationError.location
        }
    }

    private static func run(_ executable: String, _ arguments: [String]) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = arguments
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try process.run()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw UpdateError.invalidApp }
    }

    private enum InstallationError: LocalizedError {
        case location

        var errorDescription: String? {
            "Ernest can’t replace this copy. Move Ernest.app to a writable Applications folder and try again."
        }
    }
}

enum UpdateCredentials {
    private static var key: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword,
         kSecAttrService: "com.shubhayan935.ernest.updates",
         kSecAttrAccount: "github.com"]
    }

    static func savedToken() throws -> String? {
        var query = key
        query[kSecReturnData] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess else { throw keychainError(status) }
        return (result as? Data).flatMap { String(data: $0, encoding: .utf8) }
    }

    static func save(_ token: String) throws {
        let value = Data(token.utf8)
        var item = key
        item[kSecValueData] = value
        var status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(key as CFDictionary, [kSecValueData: value] as CFDictionary)
        }
        guard status == errSecSuccess else { throw keychainError(status) }
    }

    static func cliToken() -> String? {
        let path = ProcessInfo.processInfo.environment["PATH"] ?? ""
        let candidates = ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"] +
            path.split(separator: ":").filter { $0.hasPrefix("/") }.map { "\($0)/gh" }
        guard let executable = candidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else { return nil }
        let process = Process()
        let output = Pipe()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = ["auth", "token", "--hostname", "github.com"]
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        process.standardInput = FileHandle.nullDevice
        do { try process.run() } catch { return nil }
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0, let token = String(data: data, encoding: .utf8) else { return nil }
        let trimmed = token.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    private static func keychainError(_ status: OSStatus) -> NSError {
        NSError(domain: NSOSStatusErrorDomain, code: Int(status), userInfo: [
            NSLocalizedDescriptionKey: "Ernest couldn’t access your GitHub token in Keychain."
        ])
    }
}
