import Foundation
import Testing
@testable import ErnestCore

@Test func onlyNewerBuildsAreOfferedFromGitHub() async throws {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [ReleaseFixture.self]
    let feed = GitHubUpdateFeed(token: "fixture", session: URLSession(configuration: configuration))
    let update = try #require(await feed.latest(after: 7))
    #expect(update.build == 8)
    #expect(update.title == "Ernest 0.1.0")
    #expect(update.archive.path.hasSuffix("/releases/assets/12"))
    #expect(update.notes == ["New thing", "Feedback: Better navigation"])
    let archive = try await feed.download(update)
    defer { try? FileManager.default.removeItem(at: archive) }
    #expect(try GitHubUpdateFeed.checksum(of: archive) == update.sha256)
    #expect(try await feed.latest(after: 8) == nil)
    #expect(try await feed.latest(after: 9) == nil)
    let unauthorized = GitHubUpdateFeed(token: nil, session: URLSession(configuration: configuration))
    await #expect(throws: UpdateError.authorization) { try await unauthorized.latest(after: 7) }
}

@Test func verifiesSHA256AndRejectsMalformedManifest() throws {
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try Data("abc".utf8).write(to: file)
    defer { try? FileManager.default.removeItem(at: file) }
    let digest = try GitHubUpdateFeed.checksum(of: file)
    #expect(digest == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    #expect(GitHubUpdateFeed.Manifest(build: 8, sha256: digest).isValid)
    #expect(!GitHubUpdateFeed.Manifest(build: 0, sha256: digest).isValid)
    #expect(!GitHubUpdateFeed.Manifest(build: 8, sha256: String(repeating: "z", count: 64)).isValid)
}

private final class ReleaseFixture: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url else { return }
        let status: Int
        let body: String
        switch (url.lastPathComponent, request.value(forHTTPHeaderField: "Authorization"),
                request.value(forHTTPHeaderField: "Accept")) {
        case ("latest", "Bearer fixture", "application/vnd.github+json"):
            status = 200
            body = ##"{"name":"Ernest 0.1.0","body":"# Changelog\n\n## Unreleased\n\n- New thing\n- Feedback: Better navigation\n\n## 0.1.0\n\n- Old thing","assets":[{"id":11,"name":"Ernest-update.json"},{"id":12,"name":"Ernest-update.zip"}]}"##
        case ("11", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = #"{"build":8,"sha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}"#
        case ("12", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = "abc"
        default:
            status = 404
            body = "{}"
        }
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}
