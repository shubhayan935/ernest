import AppKit
import CryptoKit
import Foundation
import Security

/// Signs in with Google in the browser (PKCE, no client secret) and reads Docs with the API.
/// Google sends the user back through the app's reversed-client-ID URL scheme.
@MainActor
final class GoogleDocsClient {
    private struct Config {
        let clientID: String
        let authURL: URL
        let tokenURL: URL
        let docsURL: URL
        let driveURL: URL
        let uploadURL: URL
        let contentURL: URL
        let editorURL: URL

        var redirect: String {
            "com.googleusercontent.apps." + clientID.replacingOccurrences(of: ".apps.googleusercontent.com", with: "") + ":/oauth2redirect"
        }

        static func current() -> Config? {
            let env = ProcessInfo.processInfo.environment
            let clientID = Bundle.main.object(forInfoDictionaryKey: "GoogleClientID") as? String ?? ""
            guard clientID.hasSuffix(".apps.googleusercontent.com") else { return nil }
            let drive = env["ERNEST_GOOGLE_DRIVE_URL"]
            return Config(clientID: clientID,
                          authURL: URL(string: env["ERNEST_GOOGLE_AUTH_URL"] ?? "https://accounts.google.com/o/oauth2/v2/auth")!,
                          tokenURL: URL(string: env["ERNEST_GOOGLE_TOKEN_URL"] ?? "https://oauth2.googleapis.com/token")!,
                          docsURL: URL(string: env["ERNEST_GOOGLE_DOCS_URL"] ?? "https://docs.googleapis.com/v1/documents")!,
                          driveURL: URL(string: drive.map { $0 + "/drive/v3/files" } ?? "https://www.googleapis.com/drive/v3/files")!,
                          uploadURL: URL(string: drive.map { $0 + "/upload/drive/v3/files" } ?? "https://www.googleapis.com/upload/drive/v3/files")!,
                          contentURL: URL(string: drive.map { $0 + "/uc" } ?? "https://drive.google.com/uc")!,
                          editorURL: URL(string: env["ERNEST_GOOGLE_EDITOR_URL"] ?? "https://docs.google.com/document/d/")!)
        }
    }

    private static let scope = "https://www.googleapis.com/auth/documents https://www.googleapis.com/auth/drive.file"
    private var access: (token: String, expires: Date)?
    private var signingIn: Task<String, Error>?
    private var callback: (state: String, continuation: CheckedContinuation<[String: String], Error>)?

    var isSignedIn: Bool {
        access != nil || (GoogleCredentials.refreshToken() != nil && GoogleCredentials.scope() == Self.scope)
    }

    func editorURL(_ document: String, tab: String = "") -> String {
        let base = (Config.current()?.editorURL.absoluteString ?? "https://docs.google.com/document/d/") + document + "/edit"
        return tab.isEmpty ? base : base + "?tab=" + tab
    }

    func document(_ id: String) async throws -> Data {
        guard let config = Config.current() else { throw GoogleDocsClientError.notConfigured }
        var components = URLComponents(url: config.docsURL.appendingPathComponent(id), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "includeTabsContent", value: "true")]
        return try await send(components.url!)
    }

    func documentJSON(_ id: String) async throws -> [String: Any] {
        guard let json = try JSONSerialization.jsonObject(with: try await document(id)) as? [String: Any] else { throw GoogleDocsClientError.failed }
        return json
    }

    func create(title: String) async throws -> String {
        guard let config = Config.current() else { throw GoogleDocsClientError.notConfigured }
        let data = try await send(config.docsURL, method: "POST", json: ["title": title])
        guard let id = (try JSONSerialization.jsonObject(with: data) as? [String: Any])?["documentId"] as? String else {
            throw GoogleDocsClientError.failed
        }
        return id
    }

    /// Applies `requests`, failing with `.conflict` if the doc is no longer at `revision`. Returns the new revision and replies.
    func batchUpdate(_ id: String, _ requests: [[String: Any]], revision: String?) async throws -> (revision: String, replies: [[String: Any]]) {
        guard let config = Config.current() else { throw GoogleDocsClientError.notConfigured }
        var body: [String: Any] = ["requests": requests]
        if let revision { body["writeControl"] = ["requiredRevisionId": revision] }
        let url = URL(string: config.docsURL.absoluteString + "/" + id + ":batchUpdate")!
        let data: Data
        do { data = try await send(url, method: "POST", json: body) }
        catch GoogleDocsClientError.rejected where revision != nil {
            let current = try await documentJSON(id)["revisionId"] as? String
            throw current != revision ? GoogleDocsClientError.conflict : GoogleDocsClientError.failed
        }
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
        return ((json["writeControl"] as? [String: Any])?["requiredRevisionId"] as? String ?? "",
                json["replies"] as? [[String: Any]] ?? [])
    }

    /// Uploads an image to the user's Drive and shares it by link so Docs can fetch it. Returns its file id and URL.
    func uploadImage(_ data: Data, type: String) async throws -> (id: String, url: String) {
        guard let config = Config.current() else { throw GoogleDocsClientError.notConfigured }
        let boundary = "ernest-" + Self.randomString()
        var body = Data("--\(boundary)\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".utf8)
        body += try JSONSerialization.data(withJSONObject: ["name": "Ernest image"])
        body += Data("\r\n--\(boundary)\r\nContent-Type: \(type)\r\n\r\n".utf8) + data + Data("\r\n--\(boundary)--\r\n".utf8)
        var components = URLComponents(url: config.uploadURL, resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "uploadType", value: "multipart")]
        let reply = try await send(components.url!, method: "POST", body: body, type: "multipart/related; boundary=\(boundary)")
        guard let id = (try JSONSerialization.jsonObject(with: reply) as? [String: Any])?["id"] as? String else {
            throw GoogleDocsClientError.failed
        }
        _ = try await send(config.driveURL.appendingPathComponent(id).appendingPathComponent("permissions"), method: "POST",
                           json: ["role": "reader", "type": "anyone"])
        var content = URLComponents(url: config.contentURL, resolvingAgainstBaseURL: false)!
        content.queryItems = [URLQueryItem(name: "export", value: "download"), URLQueryItem(name: "id", value: id)]
        return (id, content.url!.absoluteString)
    }

    @discardableResult
    func deleteFile(_ id: String) async -> Bool {
        guard let config = Config.current() else { return false }
        return (try? await send(config.driveURL.appendingPathComponent(id), method: "DELETE")) != nil
    }

    private func send(_ url: URL, method: String = "GET", json: Any? = nil, body: Data? = nil, type: String? = nil) async throws -> Data {
        guard let config = Config.current() else { throw GoogleDocsClientError.notConfigured }
        for attempt in 0..<2 {
            var request = URLRequest(url: url)
            request.httpMethod = method
            request.setValue("Bearer \(try await token(config))", forHTTPHeaderField: "Authorization")
            if let json {
                request.httpBody = try JSONSerialization.data(withJSONObject: json)
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            } else if let body {
                request.httpBody = body
                request.setValue(type, forHTTPHeaderField: "Content-Type")
            }
            let data: Data, response: URLResponse
            do { (data, response) = try await URLSession.shared.data(for: request) }
            catch { throw GoogleDocsClientError.offline }
            switch (response as? HTTPURLResponse)?.statusCode ?? 0 {
            case 200..<300: return data
            case 401 where attempt == 0: access = nil
            case 400, 412: throw GoogleDocsClientError.rejected
            case 403, 404: throw GoogleDocsClientError.noAccess
            case 429, 500..<600: throw GoogleDocsClientError.rateLimited
            default: throw GoogleDocsClientError.failed
            }
        }
        throw GoogleDocsClientError.failed
    }

    nonisolated func image(_ url: URL) async throws -> (Data, String?) {
        let (data, response) = try await URLSession.shared.data(from: url)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw GoogleDocsClientError.failed }
        return (data, (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type"))
    }

    /// Finishes a sign-in when Google opens Ernest's redirect URL. Returns false for other URLs.
    func handleRedirect(_ url: URL) -> Bool {
        guard let config = Config.current(), url.absoluteString.hasPrefix(config.redirect) else { return false }
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let query = Dictionary(items.map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { first, _ in first })
        guard let callback, query["state"] == callback.state, query["code"] != nil || query["error"] != nil else { return true }
        self.callback = nil
        callback.continuation.resume(returning: query)
        return true
    }

    private func token(_ config: Config) async throws -> String {
        if let access, access.expires > Date().addingTimeInterval(60) { return access.token }
        if let refresh = GoogleCredentials.refreshToken(), GoogleCredentials.scope() == Self.scope {
            do { return try await exchange(config, ["grant_type": "refresh_token", "refresh_token": refresh]) }
            catch GoogleDocsClientError.rejectedClient { throw GoogleDocsClientError.rejectedClient }
            catch {}
        }
        if let signingIn { return try await signingIn.value }
        let task = Task { try await signIn(config) }
        signingIn = task
        defer { signingIn = nil }
        return try await task.value
    }

    private func signIn(_ config: Config) async throws -> String {
        let verifier = Self.randomString(), state = Self.randomString()
        let challenge = Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        var components = URLComponents(url: config.authURL, resolvingAgainstBaseURL: false)!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: config.clientID),
            URLQueryItem(name: "redirect_uri", value: config.redirect),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: Self.scope),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
        ]
        let query = try await withCheckedThrowingContinuation { continuation in
            callback = (state, continuation)
            NSWorkspace.shared.open(components.url!)
            Task { [weak self] in
                try? await Task.sleep(for: .seconds(300))
                guard let self, self.callback?.state == state else { return }
                self.callback = nil
                continuation.resume(throwing: GoogleDocsClientError.timedOut)
            }
        }
        NSApp.activate(ignoringOtherApps: true)
        guard let code = query["code"] else {
            throw query["error"] == "access_denied" ? GoogleDocsClientError.cancelled : GoogleDocsClientError.signInFailed
        }
        return try await exchange(config, ["grant_type": "authorization_code", "code": code,
                                           "redirect_uri": config.redirect, "code_verifier": verifier])
    }

    private func exchange(_ config: Config, _ fields: [String: String]) async throws -> String {
        var form = fields
        form["client_id"] = config.clientID
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        var request = URLRequest(url: config.tokenURL)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data(form.sorted { $0.key < $1.key }.map { key, value in
            key + "=" + (value.addingPercentEncoding(withAllowedCharacters: allowed) ?? "")
        }.joined(separator: "&").utf8)
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let token = json["access_token"] as? String else {
            if fields["grant_type"] == "refresh_token" { GoogleCredentials.clear() }
            if (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String == "invalid_client" {
                GoogleCredentials.clear()
                throw GoogleDocsClientError.rejectedClient
            }
            throw GoogleDocsClientError.signInFailed
        }
        if let refresh = json["refresh_token"] as? String { GoogleCredentials.save(refresh, scope: Self.scope) }
        access = (token, Date().addingTimeInterval(json["expires_in"] as? TimeInterval ?? 3600))
        return token
    }

    private static func randomString() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return base64URL(Data(bytes))
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

enum GoogleDocsClientError: LocalizedError {
    case notConfigured, noAccess, failed, signInFailed, cancelled, timedOut, rejectedClient, rejected, conflict, offline, rateLimited

    var errorDescription: String? {
        switch self {
        case .notConfigured: "This build of Ernest isn’t set up for Google Docs."
        case .noAccess: "Your Google account can’t open that doc. Ask its owner to share it with you."
        case .failed: "Ernest couldn’t reach Google Docs. Check your connection and try again."
        case .signInFailed: "Google sign-in didn’t finish. Try again."
        case .rejectedClient: "Google didn’t accept Ernest’s sign-in. Update Ernest and try again."
        case .cancelled: "Google sign-in was cancelled."
        case .timedOut: "Google sign-in timed out. Try again."
        case .rejected: "Google Docs didn’t accept the change."
        case .conflict: "The Google Doc changed since Ernest last synced."
        case .offline: "You’re offline. Ernest will sync when you’re back."
        case .rateLimited: "Google Docs is busy. Ernest will try again shortly."
        }
    }
}

/// Keeps the Google refresh token in Keychain, never on disk.
enum GoogleCredentials {
    static func refreshToken() -> String? { read("refresh-token").flatMap { String(data: $0, encoding: .utf8) } }
    static func scope() -> String? { read("scope").flatMap { String(data: $0, encoding: .utf8) } }
    static func save(_ token: String, scope: String) {
        _ = write("refresh-token", Data(token.utf8))
        _ = write("scope", Data(scope.utf8))
    }
    static func clear() {
        SecItemDelete(key("refresh-token") as CFDictionary)
        SecItemDelete(key("scope") as CFDictionary)
    }

    private static func key(_ account: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "com.shubhayan935.ernest.google", kSecAttrAccount: account]
    }

    private static func read(_ account: String) -> Data? {
        var query = key(account)
        query[kSecReturnData] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess else { return nil }
        return result as? Data
    }

    private static func write(_ account: String, _ value: Data) -> Bool {
        var item = key(account)
        item[kSecValueData] = value
        var status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(key(account) as CFDictionary, [kSecValueData: value] as CFDictionary)
        }
        return status == errSecSuccess
    }
}
