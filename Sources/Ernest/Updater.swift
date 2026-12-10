import AppKit
import ErnestCore

@MainActor
final class Updater {
    private let bundle = Bundle.main
    private var available: (AppUpdate, any UpdateFeed)?
    private var archive: URL?
    private var installation: UpdateInstallation?
    private var busy = false
    private var progress = 0.0
    private var cliAvailable = false
    private(set) var status: [String: Any] = ["state": "idle"]
    var changed: (([String: Any]) -> Void)?
    var readyToInstall: (() -> Void)?

    private var build: Int? {
        guard bundle.bundleURL.pathExtension == "app" else { return nil }
        return (bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String).flatMap(Int.init)
    }

    private var receipts: [[String: Any]] {
        UserDefaults.standard.array(forKey: "ernestUpdateReceipts") as? [[String: Any]] ?? []
    }
    var installed: [String: Any]? {
        guard let build else { return nil }
        return receipts.first { $0["build"] as? Int == build }
    }
    var history: [[String: Any]] { receipts }
    var unread: Bool { installed != nil && UserDefaults.standard.bool(forKey: "ernestUpdateUnread") }
    private var previous: (version: String, installation: UpdateInstallation)? {
        guard let build, let id = bundle.bundleIdentifier else { return nil }
        return UpdateInstallation.previous(at: bundle.bundleURL, identifier: id, before: build)
    }
    var previousVersion: String? { previous?.version }

    func markRead() { UserDefaults.standard.set(false, forKey: "ernestUpdateUnread") }

    func startChecking() {
        check()
        Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(60 * 60))
                guard let self, !Task.isCancelled else { return }
                check()
            }
        }
    }

    func check(manual: Bool = false) {
        guard !busy else { return }
        guard let build else {
            if manual { publish("error", message: "Open a packaged copy of Ernest to check for updates.", manual: true) }
            return
        }
        busy = true
        if manual { publish("checking", manual: true) }
        Task {
            defer { busy = false }
            do {
                #if DEBUG
                if let address = ProcessInfo.processInfo.environment["ERNEST_TEST_UPDATE_FEED"],
                   let url = URL(string: address), url.scheme == "http", url.host == "127.0.0.1" {
                    try await fetch(GitHubUpdateFeed(token: nil, endpoint: url), after: build, manual: manual)
                    return
                }
                #endif
                let preferCLI = UserDefaults.standard.bool(forKey: "ernestUpdateUseCLI")
                let (token, cli) = try await Task.detached {
                    let saved = preferCLI ? nil : try UpdateCredentials.savedToken()
                    let cli = saved == nil ? UpdateCredentials.cliToken() : nil
                    return (saved ?? cli, cli != nil)
                }.value
                cliAvailable = cli
                guard let token else { publish("setup", manual: manual); return }
                try await fetch(GitHubUpdateFeed(token: token), after: build, manual: manual)
            } catch UpdateError.authorization {
                cleanDownload()
                available = nil
                if !cliAvailable { cliAvailable = await Task.detached { UpdateCredentials.cliToken() != nil }.value }
                publish("setup", message: UpdateError.authorization.localizedDescription, manual: manual)
            } catch {
                if archive != nil {
                    publish("available", manual: manual)
                } else if manual || ((error as? URLError)?.code != .notConnectedToInternet && available != nil) {
                    publish("error", message: error.localizedDescription, manual: manual)
                } else if status["state"] as? String == "downloading" {
                    publish("idle")
                }
            }
        }
    }

    func configureCLI() {
        guard !busy, let build else { return }
        busy = true
        publish("checking", manual: true)
        Task {
            defer { busy = false }
            guard let token = await Task.detached(operation: UpdateCredentials.cliToken).value else {
                cliAvailable = false
                publish("setup", message: "Sign in with gh auth login, then try again.", manual: true)
                return
            }
            do {
                let feed = GitHubUpdateFeed(token: token)
                let update = try await feed.latest(after: build)
                UserDefaults.standard.set(true, forKey: "ernestUpdateUseCLI")
                try await accept(update, from: feed, manual: true)
            } catch {
                publish("setup", message: error.localizedDescription, manual: true)
            }
        }
    }

    func configure(in window: NSWindow) {
        guard !busy, let build else { return }
        busy = true
        let alert = NSAlert()
        alert.messageText = "Paste a GitHub token"
        alert.informativeText = "Paste a fine-grained personal access token for shubhayan935/ernest with Contents: read. Ernest saves it in your Mac’s Keychain."
        let field = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        field.setAccessibilityLabel("GitHub personal access token")
        field.placeholderString = "GitHub personal access token"
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.addButton(withTitle: "Connect")
        alert.addButton(withTitle: "Not now")
        alert.beginSheetModal(for: window) { [weak self] response in
            guard let self else { return }
            let token = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            field.stringValue = ""
            guard response == .alertFirstButtonReturn, !token.isEmpty else { busy = false; return }
            publish("checking", manual: true)
            Task {
                defer { busy = false }
                do {
                    let feed = GitHubUpdateFeed(token: token)
                    let update = try await feed.latest(after: build)
                    try await Task.detached { try UpdateCredentials.save(token) }.value
                    UserDefaults.standard.set(false, forKey: "ernestUpdateUseCLI")
                    try await accept(update, from: feed, manual: true)
                } catch {
                    publish("setup", message: error.localizedDescription, manual: true)
                }
            }
        }
    }

    func install() {
        guard !busy, let (update, _) = available, let archive, let identifier = bundle.bundleIdentifier else { return }
        busy = true
        publish("installing")
        let destination = bundle.bundleURL
        Task {
            do {
                installation = try await Task.detached {
                    return try UpdateInstallation.prepare(archive: archive, update: update,
                                                          destination: destination, identifier: identifier)
                }.value
                readyToInstall?()
            } catch {
                busy = false
                publish("error", message: error.localizedDescription, manual: true)
            }
        }
    }

    func finishInstallation(saved: Bool) -> Bool {
        guard let installation else { return false }
        defer {
            self.installation = nil
            installation.discard()
            busy = false
        }
        guard saved else {
            publish("error", message: "Your latest edits couldn’t be saved. Try updating again after saving.", manual: true)
            return false
        }
        do {
            try installation.replaceAndScheduleRelaunch()
            if !installation.rollback, let (update, _) = available {
                let info = details(for: update)
                UserDefaults.standard.set([info] + receipts.filter { $0["build"] as? Int != update.build },
                                          forKey: "ernestUpdateReceipts")
                UserDefaults.standard.set(true, forKey: "ernestUpdateUnread")
            } else {
                markRead()
            }
            cleanDownload()
            return true
        } catch {
            publish("error", message: error.localizedDescription, manual: true)
            return false
        }
    }

    func retry() {
        if archive != nil { install() } else { check(manual: true) }
    }

    func goBack(in window: NSWindow) {
        guard !busy, let previous else { return }
        let alert = NSAlert()
        alert.messageText = "Go back to \(previous.version)?"
        alert.informativeText = "Ernest restarts on the previous version. Your pages stay exactly as they are."
        alert.addButton(withTitle: "Go Back")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { [weak self] response in
            guard let self, !busy, response == .alertFirstButtonReturn else { return }
            busy = true
            installation = previous.installation
            publish("installing", targetVersion: previous.version)
            readyToInstall?()
        }
    }

    func cleanDownload() {
        if let archive { try? FileManager.default.removeItem(at: archive) }
        archive = nil
    }

    private func fetch(_ feed: any UpdateFeed, after build: Int, manual: Bool) async throws {
        let update = try await feed.latest(after: build)
        try await accept(update, from: feed, manual: manual)
    }

    private func accept(_ update: AppUpdate?, from feed: any UpdateFeed, manual: Bool) async throws {
        guard let update else {
            cleanDownload()
            available = nil
            publish(manual ? "current" : "idle", manual: manual)
            return
        }
        if archive != nil, available?.0.build == update.build {
            publish("available", manual: manual)
            return
        }
        cleanDownload()
        available = (update, feed)
        progress = 0
        publish("downloading", manual: manual)
        let file = try await feed.download(update) { [weak self] value in
            Task { @MainActor in
                guard let self, self.status["state"] as? String == "downloading", value > self.progress else { return }
                self.progress = value
                self.publish("downloading", manual: manual)
            }
        }
        do {
            let checksum = try await Task.detached { try GitHubUpdateFeed.checksum(of: file) }.value
            guard checksum == update.sha256 else { throw UpdateError.checksum }
            archive = file
            publish("available", manual: manual)
        } catch {
            try? FileManager.default.removeItem(at: file)
            throw error
        }
    }

    private func details(for update: AppUpdate) -> [String: Any] {
        let version = update.title.hasPrefix("Ernest ") ? String(update.title.dropFirst("Ernest ".count)) : update.title
        return ["build": update.build, "title": update.title, "version": version, "notes": update.notes,
                "publishedAt": update.publishedAt ?? ISO8601DateFormatter().string(from: .now)]
    }

    private func publish(_ state: String, message: String? = nil, manual: Bool = false, targetVersion: String? = nil) {
        status = ["state": state, "manual": manual]
        if let message { status["message"] = message }
        if let (update, _) = available { status.merge(details(for: update)) { _, new in new } }
        if let targetVersion { status["version"] = targetVersion }
        if state == "downloading" { status["progress"] = progress }
        if state == "setup" { status["cliAvailable"] = cliAvailable }
        changed?(status)
    }
}
