import AppKit
import CryptoKit
import Foundation
import Network
import Security

/// Signs in with Google through the loopback redirect flow (PKCE) and reads Docs with the API.
@MainActor
final class GoogleDocsClient {
    private struct Config {
        let clientID: String
        let clientSecret: String
        let authURL: URL
        let tokenURL: URL
        let docsURL: URL

        static func current() -> Config? {
            guard let client = GoogleCredentials.client() else { return nil }
            let env = ProcessInfo.processInfo.environment
            return Config(clientID: client.id, clientSecret: client.secret,
                          authURL: URL(string: env["ERNEST_GOOGLE_AUTH_URL"] ?? "https://accounts.google.com/o/oauth2/v2/auth")!,
                          tokenURL: URL(string: env["ERNEST_GOOGLE_TOKEN_URL"] ?? "https://oauth2.googleapis.com/token")!,
                          docsURL: URL(string: env["ERNEST_GOOGLE_DOCS_URL"] ?? "https://docs.googleapis.com/v1/documents")!)
        }
    }

    private static let scope = "https://www.googleapis.com/auth/documents.readonly"
    private var access: (token: String, expires: Date)?
    private var signingIn: Task<String, Error>?

    func document(_ id: String) async throws -> Data {
        guard let config = Config.current() else { throw GoogleDocsClientError.notConfigured }
        var components = URLComponents(url: config.docsURL.appendingPathComponent(id), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "includeTabsContent", value: "true")]
        for attempt in 0..<2 {
            var request = URLRequest(url: components.url!)
            request.setValue("Bearer \(try await token(config))", forHTTPHeaderField: "Authorization")
            let (data, response) = try await URLSession.shared.data(for: request)
            switch (response as? HTTPURLResponse)?.statusCode ?? 0 {
            case 200: return data
            case 401 where attempt == 0: access = nil
            case 403, 404: throw GoogleDocsClientError.noAccess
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

    private func token(_ config: Config) async throws -> String {
        if let access, access.expires > Date().addingTimeInterval(60) { return access.token }
        if let refresh = GoogleCredentials.refreshToken() {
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
        let receiver = try LoopbackReceiver(state: state)
        let redirect = "http://127.0.0.1:\(try await receiver.start())"
        var components = URLComponents(url: config.authURL, resolvingAgainstBaseURL: false)!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: config.clientID),
            URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: Self.scope),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "access_type", value: "offline"),
            URLQueryItem(name: "prompt", value: "consent"),
        ]
        NSWorkspace.shared.open(components.url!)
        let query = try await receiver.wait()
        NSApp.activate(ignoringOtherApps: true)
        guard query["state"] == state else { throw GoogleDocsClientError.signInFailed }
        guard let code = query["code"] else {
            throw query["error"] == "access_denied" ? GoogleDocsClientError.cancelled : GoogleDocsClientError.signInFailed
        }
        return try await exchange(config, ["grant_type": "authorization_code", "code": code,
                                           "redirect_uri": redirect, "code_verifier": verifier])
    }

    private func exchange(_ config: Config, _ fields: [String: String]) async throws -> String {
        var form = fields
        form["client_id"] = config.clientID
        form["client_secret"] = config.clientSecret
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
                GoogleCredentials.clearClient()
                throw GoogleDocsClientError.rejectedClient
            }
            throw GoogleDocsClientError.signInFailed
        }
        if let refresh = json["refresh_token"] as? String { GoogleCredentials.save(refresh) }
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
    case notConfigured, noAccess, failed, signInFailed, cancelled, timedOut, invalidClient, rejectedClient, keychain

    var errorDescription: String? {
        switch self {
        case .notConfigured: "Connect Google Docs to import this doc."
        case .noAccess: "Your Google account can’t open that doc. Ask its owner to share it with you."
        case .failed: "Ernest couldn’t reach Google Docs. Check your connection and try again."
        case .signInFailed: "Google sign-in didn’t finish. Try again."
        case .rejectedClient: "Google didn’t accept that client ID and secret. Import again to enter them."
        case .cancelled: "Google sign-in was cancelled."
        case .timedOut: "Google sign-in timed out. Try again."
        case .invalidClient: "Paste a Desktop client ID ending in .apps.googleusercontent.com and its client secret."
        case .keychain: "Ernest couldn’t save the Google client in Keychain."
        }
    }
}

/// Receives the one OAuth redirect on 127.0.0.1 and answers it with a short page.
private final class LoopbackReceiver: @unchecked Sendable {
    private let listener: NWListener
    private let queue = DispatchQueue(label: "com.shubhayan935.ernest.google-loopback")
    private var ready: CheckedContinuation<UInt16, Error>?
    private var waiting: CheckedContinuation<[String: String], Error>?
    private var result: Result<[String: String], Error>?
    private let state: String

    init(state: String) throws {
        self.state = state
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: .any)
        listener = try NWListener(using: parameters)
    }

    func start() async throws -> UInt16 {
        try await withCheckedThrowingContinuation { continuation in
            queue.async { [self] in
                ready = continuation
                listener.stateUpdateHandler = { [weak self] state in self?.changed(state) }
                listener.newConnectionHandler = { [weak self] connection in self?.accept(connection) }
                listener.start(queue: queue)
            }
        }
    }

    func wait(timeout: TimeInterval = 300) async throws -> [String: String] {
        queue.asyncAfter(deadline: .now() + timeout) { [weak self] in self?.finish(.failure(GoogleDocsClientError.timedOut)) }
        return try await withCheckedThrowingContinuation { continuation in
            queue.async { [self] in
                if let result { continuation.resume(with: result) } else { waiting = continuation }
            }
        }
    }

    private func changed(_ state: NWListener.State) {
        switch state {
        case .ready:
            ready?.resume(returning: listener.port?.rawValue ?? 0)
            ready = nil
        case .failed(let error):
            ready?.resume(throwing: error)
            ready = nil
            finish(.failure(error))
        default: break
        }
    }

    private func accept(_ connection: NWConnection) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16_384) { [weak self] data, _, _, _ in
            guard let self else { return }
            let line = data.flatMap { String(data: $0, encoding: .utf8) }?.split(separator: "\r\n").first ?? ""
            let target = line.split(separator: " ").dropFirst().first.map(String.init) ?? ""
            let items = URLComponents(string: "http://127.0.0.1" + target)?.queryItems ?? []
            let query = Dictionary(items.map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { first, _ in first })
            let handled = query["state"] == self.state && (query["code"] != nil || query["error"] != nil)
            let body = handled
                ? "<!doctype html><meta charset=utf-8><title>Ernest</title><body style=\"font:16px -apple-system;margin:4em;text-align:center\">You’re signed in. Return to Ernest to finish importing.</body>"
                : "Not found"
            let response = "HTTP/1.1 \(handled ? "200 OK" : "404 Not Found")\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(body.utf8.count)\r\nConnection: close\r\n\r\n\(body)"
            connection.send(content: Data(response.utf8), completion: .contentProcessed { _ in connection.cancel() })
            if handled { self.finish(.success(query)) }
        }
    }

    private func finish(_ outcome: Result<[String: String], Error>) {
        guard result == nil else { return }
        result = outcome
        listener.cancel()
        waiting?.resume(with: outcome)
        waiting = nil
    }
}

/// Keeps the Desktop OAuth client and the refresh token in Keychain, never on disk.
enum GoogleCredentials {
    static var defaultClientID: String { Bundle.main.object(forInfoDictionaryKey: "GoogleClientID") as? String ?? "" }

    static func client() -> (id: String, secret: String)? {
        guard let data = read("oauth-client"),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: String],
              let id = json["id"], let secret = json["secret"], !id.isEmpty, !secret.isEmpty else { return nil }
        return (id, secret)
    }

    static func saveClient(id: String, secret: String) throws {
        let id = id.trimmingCharacters(in: .whitespacesAndNewlines), secret = secret.trimmingCharacters(in: .whitespacesAndNewlines)
        guard id.hasSuffix(".apps.googleusercontent.com"), !secret.isEmpty else { throw GoogleDocsClientError.invalidClient }
        if client()?.id != id { clear() }
        guard write("oauth-client", try JSONSerialization.data(withJSONObject: ["id": id, "secret": secret])) else {
            throw GoogleDocsClientError.keychain
        }
    }

    static func refreshToken() -> String? { read("refresh-token").flatMap { String(data: $0, encoding: .utf8) } }
    static func save(_ token: String) { _ = write("refresh-token", Data(token.utf8)) }
    static func clear() { SecItemDelete(key("refresh-token") as CFDictionary) }
    static func clearClient() { SecItemDelete(key("oauth-client") as CFDictionary); clear() }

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
