import AppKit
import ErnestCore

@MainActor
final class Updater {
    private let bundle = Bundle.main
    private var available: (AppUpdate, any UpdateFeed)?
    private var installation: UpdateInstallation?
    private var busy = false
    private(set) var status: [String: Any] = ["state": "idle"]
    var changed: (([String: Any]) -> Void)?
    var readyToInstall: (() -> Void)?

    private var build: Int? {
        guard bundle.bundleURL.pathExtension == "app" else { return nil }
        return (bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String).flatMap(Int.init)
    }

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
                let token = try await Task.detached { try UpdateCredentials.savedToken() ?? UpdateCredentials.cliToken() }.value
                guard let token else { publish("setup", manual: manual); return }
                try await fetch(GitHubUpdateFeed(token: token), after: build, manual: manual)
            } catch UpdateError.authorization {
                available = nil
                publish("setup", message: UpdateError.authorization.localizedDescription, manual: manual)
            } catch {
                if manual { publish("error", message: error.localizedDescription, manual: true) }
            }
        }
    }

    func configure(in window: NSWindow) {
        guard !busy, let build else { return }
        busy = true
        let alert = NSAlert()
        alert.messageText = "Connect GitHub updates"
        alert.informativeText = "Paste a fine-grained personal access token for shubhayan935/ernest with Contents: read. Ernest saves it in your Mac’s Keychain."
        let field = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        field.setAccessibilityLabel("GitHub personal access token")
        field.placeholderString = "GitHub personal access token"
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.addButton(withTitle: "Connect")
        alert.addButton(withTitle: "Cancel")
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
                    accept(update, from: feed, manual: true)
                } catch {
                    publish("setup", message: error.localizedDescription, manual: true)
                }
            }
        }
    }

    func install() {
        guard !busy, let (update, feed) = available, let identifier = bundle.bundleIdentifier else { return }
        busy = true
        publish("installing")
        let destination = bundle.bundleURL
        Task {
            do {
                let archive = try await feed.download(update)
                installation = try await Task.detached {
                    defer { try? FileManager.default.removeItem(at: archive) }
                    return try UpdateInstallation.prepare(archive: archive, update: update,
                                                          destination: destination, identifier: identifier)
                }.value
                readyToInstall?()
            } catch {
                busy = false
                publish("available", message: error.localizedDescription, manual: true)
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
            publish("available", message: "Your latest edits couldn’t be saved. Try updating again after saving.", manual: true)
            return false
        }
        do {
            try installation.replaceAndScheduleRelaunch()
            return true
        } catch {
            publish("available", message: error.localizedDescription, manual: true)
            return false
        }
    }

    private func fetch(_ feed: any UpdateFeed, after build: Int, manual: Bool) async throws {
        let update = try await feed.latest(after: build)
        accept(update, from: feed, manual: manual)
    }

    private func accept(_ update: AppUpdate?, from feed: any UpdateFeed, manual: Bool) {
        available = update.map { ($0, feed) }
        publish(update == nil ? (manual ? "current" : "idle") : "available", manual: manual)
    }

    private func publish(_ state: String, message: String? = nil, manual: Bool = false) {
        status = ["state": state, "manual": manual]
        if let message { status["message"] = message }
        if let (update, _) = available, state == "available" {
            status["build"] = update.build
            status["title"] = update.title
            status["notes"] = update.notes
        }
        changed?(status)
    }
}
