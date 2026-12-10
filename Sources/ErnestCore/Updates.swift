import CryptoKit
import Foundation

public struct AppUpdate: Sendable {
    public let build: Int
    public let sha256: String
    public let title: String
    public let notes: [String]
    public let archive: URL
    public let publishedAt: String?

    public init(build: Int, sha256: String, title: String, notes: [String], archive: URL, publishedAt: String? = nil) {
        self.build = build
        self.sha256 = sha256
        self.title = title
        self.notes = notes
        self.archive = archive
        self.publishedAt = publishedAt
    }
}

public protocol UpdateFeed: Sendable {
    func latest(after build: Int) async throws -> AppUpdate?
    func download(_ update: AppUpdate, progress: @escaping @Sendable (Double) -> Void) async throws -> URL
}

public extension UpdateFeed {
    func download(_ update: AppUpdate) async throws -> URL {
        try await download(update, progress: { _ in })
    }
}

public enum UpdateError: LocalizedError {
    case authorization, unavailable, invalidRelease, checksum, invalidApp

    public var errorDescription: String? {
        switch self {
        case .authorization: "GitHub denied access. Use a token with read access to Ernest’s repository contents."
        case .unavailable: "Couldn’t reach Ernest’s releases. Try again later."
        case .invalidRelease: "This release has incomplete update information."
        case .checksum: "The download didn’t match the release checksum. Ernest wasn’t changed."
        case .invalidApp: "The download isn’t a valid Ernest app for this release."
        }
    }
}

public struct GitHubUpdateFeed: UpdateFeed {
    private struct Release: Decodable {
        struct Asset: Decodable {
            let name: String
            let id: Int
            let label: String?

            var advertisedBuild: Int? {
                guard let label, label.hasPrefix("Build ") else { return nil }
                return Int(label.dropFirst("Build ".count))
            }
        }
        let name: String?
        let body: String?
        let draft: Bool
        let prerelease: Bool
        let assets: [Asset]
        let published_at: String?
    }

    private struct BuildHint: Decodable { let build: Int }

    struct Manifest: Decodable {
        let build: Int
        let sha256: String

        var isValid: Bool {
            build > 0 && sha256.utf8.count == 64 && sha256.utf8.allSatisfy {
                (48...57).contains($0) || (97...102).contains($0)
            }
        }
    }

    private final class TransferDelegate: NSObject, URLSessionDownloadDelegate {
        let progress: @Sendable (Double) -> Void

        init(progress: @escaping @Sendable (Double) -> Void = { _ in }) {
            self.progress = progress
        }

        func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {}

        func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64,
                        totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
            guard totalBytesExpectedToWrite > 0 else { return }
            progress(min(1, Double(totalBytesWritten) / Double(totalBytesExpectedToWrite)))
        }

        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
            guard request.url?.scheme == "https" else { completionHandler(nil); return }
            var redirected = request
            redirected.setValue(nil, forHTTPHeaderField: "Authorization")
            completionHandler(redirected)
        }
    }

    private let token: String?
    private let endpoint: URL
    private let session: URLSession

    public init(token: String?, endpoint: URL = URL(string: "https://api.github.com/repos/shubhayan935/ernest/releases")!,
                session: URLSession = URLSession(configuration: .ephemeral)) {
        self.token = token
        self.endpoint = endpoint
        self.session = session
    }

    public func latest(after build: Int) async throws -> AppUpdate? {
        let listing = endpoint.appending(queryItems: [URLQueryItem(name: "per_page", value: "10")])
        let data = try await read(request(listing))
        let releases = try JSONDecoder().decode([Release].self, from: data)
        var newest: AppUpdate?
        var highestMalformed = build
        for release in releases where !release.draft && !release.prerelease {
            guard let archive = release.assets.first(where: { $0.name == "Ernest-update.zip" }) else { continue }
            let advertised = archive.advertisedBuild
            guard let manifestAsset = release.assets.first(where: { $0.name == "Ernest-update.json" }) else {
                highestMalformed = max(highestMalformed, advertised ?? build)
                continue
            }
            let manifestData = try await read(assetRequest(assetURL(manifestAsset.id)))
            let manifest = try? JSONDecoder().decode(Manifest.self, from: manifestData)
            guard let manifest, manifest.isValid, advertised == nil || advertised == manifest.build else {
                let hint = advertised ?? (try? JSONDecoder().decode(BuildHint.self, from: manifestData))?.build
                highestMalformed = max(highestMalformed, hint ?? build)
                continue
            }
            guard manifest.build > (newest?.build ?? build) else { continue }
            newest = AppUpdate(build: manifest.build, sha256: manifest.sha256, title: release.name ?? "Ernest",
                               notes: Self.notes(from: release.body ?? ""), archive: assetURL(archive.id),
                               publishedAt: release.published_at)
        }
        guard highestMalformed <= (newest?.build ?? build) else { throw UpdateError.invalidRelease }
        return newest
    }

    public func download(_ update: AppUpdate, progress: @escaping @Sendable (Double) -> Void) async throws -> URL {
        guard let id = Int(update.archive.lastPathComponent), assetURL(id) == update.archive else {
            throw UpdateError.invalidRelease
        }
        let (file, response) = try await session.download(for: assetRequest(update.archive), delegate: TransferDelegate(progress: progress))
        do { try validate(response) } catch {
            try? FileManager.default.removeItem(at: file)
            throw error
        }
        return file
    }

    static func notes(from body: String) -> [String] {
        var result: [String] = []
        var foundSection = false
        var continuingBullet = false
        for line in body.components(separatedBy: .newlines) {
            if line.hasPrefix("## ") {
                if foundSection || !result.isEmpty { break }
                foundSection = true
            } else if line.hasPrefix("- ") {
                result.append(String(line.dropFirst(2)))
                continuingBullet = true
            } else if continuingBullet, line.hasPrefix("  ") || line.hasPrefix("\t") {
                let continuation = line.trimmingCharacters(in: .whitespaces)
                if !continuation.isEmpty { result[result.count - 1] += "\n" + continuation }
            } else {
                continuingBullet = false
            }
        }
        if !result.isEmpty { return result }
        let plain = body.trimmingCharacters(in: .whitespacesAndNewlines)
        return plain.isEmpty ? [] : [plain]
    }

    public static func checksum(of url: URL) throws -> String {
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        var hash = SHA256()
        while let data = try file.read(upToCount: 1_048_576), !data.isEmpty { hash.update(data: data) }
        return hash.finalize().map { String(format: "%02x", $0) }.joined()
    }

    private func request(_ url: URL, accept: String = "application/vnd.github+json") -> URLRequest {
        var request = URLRequest(url: url, timeoutInterval: 30)
        request.setValue(accept, forHTTPHeaderField: "Accept")
        request.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        return request
    }

    private func assetURL(_ id: Int) -> URL {
        endpoint.appendingPathComponent("assets").appendingPathComponent(String(id))
    }

    private func assetRequest(_ url: URL) -> URLRequest {
        request(url, accept: "application/octet-stream")
    }

    private func read(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await session.data(for: request, delegate: TransferDelegate())
        try validate(response)
        return data
    }

    private func validate(_ response: URLResponse) throws {
        guard let http = response as? HTTPURLResponse else { throw UpdateError.unavailable }
        switch http.statusCode {
        case 200: return
        case 401, 404: throw UpdateError.authorization
        case 403 where http.value(forHTTPHeaderField: "X-RateLimit-Remaining") != "0": throw UpdateError.authorization
        default: throw UpdateError.unavailable
        }
    }
}
