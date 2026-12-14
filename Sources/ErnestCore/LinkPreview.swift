import Darwin
import Foundation
import ImageIO
import UniformTypeIdentifiers

public struct LinkPreview: Encodable, Sendable {
    public let title: String?
    public let image: String

    private final class Redirects: NSObject, URLSessionTaskDelegate {
        let original: URL?

        init(original: URL? = nil) { self.original = original }

        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? {
            guard let original = original ?? task.originalRequest?.url, let url = request.url,
                  LinkPreview.allowsDestination(url, from: original) else { return nil }
            return request
        }
    }

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.timeoutIntervalForRequest = 4
        config.timeoutIntervalForResource = 6
        return URLSession(configuration: config, delegate: Redirects(), delegateQueue: nil)
    }()

    public static func fetch(_ href: String) async -> LinkPreview? {
        guard let url = URL(string: href), isWebURL(url) else { return nil }
        do {
            let (data, response) = try await download(url)
            if response.mimeType?.hasPrefix("image/") == true, let image = thumbnail(data) {
                return LinkPreview(title: nil, image: image)
            }
            guard ["text/html", "application/xhtml+xml"].contains(response.mimeType ?? ""),
                  let base = response.url else { return nil }
            let html = decodeHTML(data, truncated: data.count == htmlLimit)
            let (title, imageURL) = metadata(in: html, base: base)
            guard let imageURL, allowsDestination(imageURL, from: url) else { return nil }
            let (imageData, imageResponse) = try await download(imageURL, original: url)
            guard imageResponse.mimeType?.hasPrefix("image/") == true,
                  let image = thumbnail(imageData) else { return nil }
            return LinkPreview(title: title, image: image)
        } catch { return nil }
    }

    private static func isWebURL(_ url: URL) -> Bool {
        ["http", "https"].contains(url.scheme?.lowercased() ?? "") &&
            url.host?.isEmpty == false && url.user == nil && url.password == nil
    }

    static func allowsDestination(_ destination: URL, from original: URL) -> Bool {
        guard isWebURL(destination), let host = destination.host, let originalHost = original.host else { return false }
        let destinations = addressPrivacy(host)
        guard !destinations.isEmpty else { return false }
        if destinations.allSatisfy({ !$0 }) { return true }
        let origins = addressPrivacy(originalHost)
        return !origins.isEmpty && origins.allSatisfy { $0 }
    }

    private static func addressPrivacy(_ host: String) -> [Bool] {
        let name = host.trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
        var hints = addrinfo()
        hints.ai_family = AF_UNSPEC
        hints.ai_socktype = SOCK_STREAM
        var result: UnsafeMutablePointer<addrinfo>?
        guard getaddrinfo(name, nil, &hints, &result) == 0, let result else { return [] }
        defer { freeaddrinfo(result) }
        var current: UnsafeMutablePointer<addrinfo>? = result
        var addresses: [Bool] = []
        while let info = current?.pointee {
            defer { current = info.ai_next }
            guard let address = info.ai_addr else { continue }
            if info.ai_family == AF_INET {
                var ip = UnsafeRawPointer(address).load(as: sockaddr_in.self).sin_addr
                addresses.append(withUnsafeBytes(of: &ip) { isPrivateIPv4($0) })
            } else if info.ai_family == AF_INET6 {
                var ip = UnsafeRawPointer(address).load(as: sockaddr_in6.self).sin6_addr
                addresses.append(withUnsafeBytes(of: &ip) { bytes in
                    if bytes.prefix(10).allSatisfy({ $0 == 0 }), bytes[10] == 0xff, bytes[11] == 0xff {
                        return isPrivateIPv4(bytes.suffix(4))
                    }
                    return bytes.prefix(12).allSatisfy { $0 == 0 } ||
                        bytes[0] & 0xfe == 0xfc || (bytes[0] == 0xfe && bytes[1] & 0xc0 == 0x80) ||
                        bytes[0] == 0xff
                })
            }
        }
        return addresses
    }

    private static func isPrivateIPv4(_ bytes: some Collection<UInt8>) -> Bool {
        let address = Array(bytes)
        let first = address[0], second = address[1]
        return first == 0 || first == 10 || first == 127 || first >= 224 ||
            (first == 100 && (64...127).contains(second)) || (first == 169 && second == 254) ||
            (first == 172 && (16...31).contains(second)) || (first == 192 && second == 168)
    }

    private static let htmlLimit = 256 * 1024

    static func decodeHTML(_ data: Data, truncated: Bool) -> String {
        if let html = String(data: data, encoding: .utf8) { return html }
        if truncated, let start = data.suffix(3).lastIndex(where: { $0 & 0xc0 != 0x80 }) {
            let byte = data[start]
            let length = switch byte {
            case 0xc2...0xdf: 2
            case 0xe0...0xef: 3
            case 0xf0...0xf4: 4
            default: 0
            }
            if data.endIndex - start < length,
               let html = String(data: data.prefix(upTo: start), encoding: .utf8) { return html }
        }
        return String(data: data, encoding: .windowsCP1252) ?? ""
    }

    private static func download(_ url: URL, original: URL? = nil) async throws -> (Data, HTTPURLResponse) {
        let (bytes, response) = try await session.bytes(from: url, delegate: original.map { Redirects(original: $0) })
        defer { bytes.task.cancel() }
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        let isImage = http.mimeType?.hasPrefix("image/") == true
        let limit = isImage ? 4 * 1024 * 1024 : htmlLimit
        if isImage && http.expectedContentLength > limit { throw URLError(.dataLengthExceedsMaximum) }
        var data = Data()
        for try await byte in bytes {
            if data.count == limit {
                if isImage { throw URLError(.dataLengthExceedsMaximum) }
                break
            }
            data.append(byte)
        }
        return (data, http)
    }

    private static func thumbnail(_ data: Data) -> String? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: 560,
              ] as CFDictionary) else { return nil }
        let output = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(output, UTType.jpeg.identifier as CFString, 1, nil) else {
            return nil
        }
        CGImageDestinationAddImage(destination, image, [kCGImageDestinationLossyCompressionQuality: 0.82] as CFDictionary)
        guard CGImageDestinationFinalize(destination) else { return nil }
        return "data:image/jpeg;base64," + output.base64EncodedString()
    }

    static func metadata(in html: String, base: URL) -> (title: String?, image: URL?) {
        var pageTitle: String?
        var values: [String: String] = [:]
        for token in html.matches(of: /(?is)<!--.*?-->|<(script|style)\b[^>]*>.*?<\/\1\s*>|<title\b[^>]*>(.*?)<\/title\s*>|<\/head\s*>|<body\b|<meta\b((?:"[^"]*"|'[^']*'|[^'">])*)>/) {
            if token.0.lowercased().hasPrefix("</head") || token.0.lowercased().hasPrefix("<body") { break }
            if let title = token.2 { pageTitle = clean(title) }
            guard let attributes = token.3 else { continue }
            var fields: [String: String] = [:]
            for field in attributes.matches(of: /([^\s=\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s'"`=<>]+))/) {
                fields[String(field.1).lowercased()] = String(field.2 ?? field.3 ?? field.4 ?? "")
            }
            if let name = (fields["property"] ?? fields["name"])?.lowercased(),
               let content = fields["content"], values[name] == nil {
                values[name] = clean(content)
            }
        }
        let image = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image"]
            .compactMap { key -> URL? in
                guard let value = values[key], let url = URL(string: value, relativeTo: base)?.absoluteURL,
                      isWebURL(url) else { return nil }
                return url
            }.first
        let title = values["og:title"] ?? values["twitter:title"] ?? pageTitle
        return (title.map { String($0.prefix(200)) }, image)
    }

    private static func clean(_ text: Substring) -> String? { clean(String(text)) }

    private static func clean(_ text: String) -> String? {
        var value = text
        for match in text.matches(of: /&(#x[\da-fA-F]+|#\d+|amp|quot|apos|lt|gt|nbsp);/).reversed() {
            let entity = match.1
            let decoded: String?
            if entity.hasPrefix("#") {
                let hex = entity.hasPrefix("#x")
                decoded = UInt32(entity.dropFirst(hex ? 2 : 1), radix: hex ? 16 : 10)
                    .flatMap(Unicode.Scalar.init).map(String.init)
            } else {
                decoded = ["amp": "&", "quot": "\"", "apos": "'", "lt": "<", "gt": ">", "nbsp": " "][String(entity)]
            }
            if let decoded { value.replaceSubrange(match.range, with: decoded) }
        }
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}
