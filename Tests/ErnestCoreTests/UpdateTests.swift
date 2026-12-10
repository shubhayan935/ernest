import Foundation
import os
import Testing
@testable import ErnestCore

@Test func onlyNewerBuildsAreOfferedFromGitHub() async throws {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [ReleaseFixture.self]
    let feed = GitHubUpdateFeed(token: "fixture", session: URLSession(configuration: configuration))
    let update = try #require(await feed.latest(after: 7))
    #expect(update.build == 8)
    #expect(update.title == "Ernest 0.1.0")
    #expect(update.publishedAt == "2026-12-10T02:14:00Z")
    #expect(update.archive.path.hasSuffix("/releases/assets/12"))
    #expect(update.archiveSize == 3)
    #expect(update.notes == ["New thing", "Feedback: Better navigation"])
    let progress = OSAllocatedUnfairLock(initialState: [Double]())
    let archive = try await feed.download(update) { value in
        progress.withLock { $0.append(value) }
    }
    defer { try? FileManager.default.removeItem(at: archive) }
    #expect(try GitHubUpdateFeed.checksum(of: archive) == update.sha256)
    #expect(progress.withLock { $0.last } == 1)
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

@Test func releaseNotesPreserveIndentedFeedbackContinuations() {
    let body = """
    ## Unreleased
    - Feedback: Center the close button
      on tabs at every width.
    - Faster search.

    Unrelated prose.
      Indented prose outside the list.

    ## Previous
    - An older fix.
    """
    #expect(GitHubUpdateFeed.notes(from: body) == ["Feedback: Center the close button\non tabs at every width.", "Faster search."])
}

@Test func highestStableBuildWinsWhenGitHubListsReleasesOutOfOrder() async throws {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [ReleaseFixture.self]
    let feed = GitHubUpdateFeed(token: "fixture", session: URLSession(configuration: configuration))
    #expect(try await feed.latest(after: 5)?.build == 8)
}

@Test func malformedManifestOnlyBlocksTheHighestBuild() async throws {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [ReleaseFixture.self]
    let session = URLSession(configuration: configuration)
    let feed = GitHubUpdateFeed(token: "fixture", session: session)
    #expect(try await feed.latest(after: 5)?.build == 8)
    let brokenHighest = GitHubUpdateFeed(token: "fixture", endpoint: URL(string: "https://api.github.com/broken-highest/releases")!,
                                         session: session)
    await #expect(throws: UpdateError.invalidRelease) { try await brokenHighest.latest(after: 5) }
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
        case ("releases", "Bearer fixture", "application/vnd.github+json"):
            status = 200
            let brokenBuild = url.path.contains("broken-highest") ? 9 : 7
            body = ##"""
            [
              {"draft":false,"prerelease":false,"assets":[{"id":51,"name":"Ernest-update.json"},{"id":52,"name":"Ernest-update.zip","label":"Build \##(brokenBuild)"}]},
              {"draft":false,"prerelease":false,"assets":[{"id":21,"name":"Ernest-update.json"},{"id":22,"name":"Ernest-update.zip"}]},
              {"draft":true,"prerelease":false,"assets":[{"id":31,"name":"Ernest-update.json"},{"id":32,"name":"Ernest-update.zip"}]},
              {"draft":false,"prerelease":true,"assets":[{"id":41,"name":"Ernest-update.json"},{"id":42,"name":"Ernest-update.zip"}]},
              {"draft":false,"prerelease":false,"name":"Ernest 0.1.0","published_at":"2026-12-10T02:14:00Z","body":"# Changelog\n\n## Unreleased\n\n- New thing\n- Feedback: Better navigation\n\n## 0.1.0\n\n- Old thing","assets":[{"id":11,"name":"Ernest-update.json"},{"id":12,"name":"Ernest-update.zip"}]}
            ]
            """##
        case ("11", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = #"{"build":8,"sha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad","size":3}"#
        case ("12", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = "abc"
        case ("21", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = #"{"build":6,"sha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}"#
        case ("31", "Bearer fixture", "application/octet-stream"), ("41", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = #"{"build":9,"sha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}"#
        case ("51", "Bearer fixture", "application/octet-stream"):
            status = 200
            body = "{ malformed JSON"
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
