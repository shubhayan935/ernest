import CryptoKit
import Foundation

public enum ImageAssetError: LocalizedError {
    case invalidImage

    public var errorDescription: String? { "Ernest couldn’t read that image." }
}

public struct ImageAsset: Sendable {
    public let data: Data
    public let type: String

    private static let types = [
        "png": "image/png", "jpg": "image/jpeg", "gif": "image/gif", "webp": "image/webp",
        "svg": "image/svg+xml", "avif": "image/avif", "bmp": "image/bmp", "tif": "image/tiff",
        "ico": "image/x-icon", "heic": "image/heic", "heif": "image/heif",
    ]
    private static let references = try! NSRegularExpression(
        pattern: #"(?:^|(?<=[(<"']))(?:\.\./)*\.assets/([0-9a-f]{64}\.[a-z0-9]+)"#)
    private static let inlineURLs = try! NSRegularExpression(
        pattern: #"(?i)data:image/[a-z0-9.+-]+(?:;[^;,\s<>")]+)*;base64,[a-z0-9+/=%]+"#)
    private static let code = try! NSRegularExpression(
        pattern: #"^[ \t]*(?:>[ \t]*)*(?<fence>\x60{3,}(?!\x60)|~{3,}(?!~))[^\r\n]*(?:\r?\n|$)[\s\S]*?(?:^[ \t]*(?:>[ \t]*)*\k<fence>(?:(?<=\x60)\x60*|(?<=~)~*)[ \t]*\r?$|(?![\s\S]))|(?<![\\\x60])(?<ticks>\x60+)(?!\x60)(?:(?!\r?\n[ \t]*\r?\n)[\s\S])*?(?<!\x60)\k<ticks>(?!\x60)"#,
        options: .anchorsMatchLines)

    public init(data: Data, type: String?) {
        self.data = data
        let declared = type?.split(separator: ";").first?.trimmingCharacters(in: .whitespaces).lowercased()
        switch declared {
        case "image/jpg": self.type = "image/jpeg"
        case "image/vnd.microsoft.icon": self.type = "image/x-icon"
        case let type? where Self.types.values.contains(type): self.type = type
        default: self.type = Self.sniff(data)
        }
    }

    public init?(inline url: String) {
        guard let comma = url.firstIndex(of: ","), url.lowercased().hasPrefix("data:image/"),
              url[..<comma].lowercased().hasSuffix(";base64"),
              let encoded = url[url.index(after: comma)...].removingPercentEncoding,
              let data = Data(base64Encoded: encoded), !data.isEmpty else { return nil }
        self.init(data: data, type: String(url[url.index(url.startIndex, offsetBy: 5)..<comma].dropLast(7)))
    }

    var name: String {
        let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        return digest + "." + (Self.types.first { $0.value == type }?.key ?? "png")
    }

    static func type(for name: String) -> String? {
        guard name.wholeMatch(of: /[0-9a-f]{64}\.[a-z0-9]+/) != nil,
              let ext = name.split(separator: ".").last else { return nil }
        return types[String(ext)]
    }

    static func markdownReferences(in text: String) -> [(range: Range<String.Index>, name: String)] {
        guard text.contains(".assets/") else { return [] }
        return references.matches(in: text, range: NSRange(text.startIndex..., in: text)).compactMap { match in
            guard let range = Range(match.range, in: text), let name = Range(match.range(at: 1), in: text) else { return nil }
            return (range, String(text[name]))
        }
    }

    static func inlineReferences(in text: String) -> [Range<String.Index>] {
        guard text.range(of: "data:image/", options: .caseInsensitive) != nil else { return [] }
        let entire = NSRange(text.startIndex..., in: text)
        let protected = code.matches(in: text, range: entire).map(\.range)
        return inlineURLs.matches(in: text, range: entire).compactMap { match in
            guard !protected.contains(where: { $0.contains(match.range.location) }) else { return nil }
            return Range(match.range, in: text)
        }
    }

    private static func sniff(_ data: Data) -> String {
        let bytes = [UInt8](data.prefix(12))
        if bytes.starts(with: [0xFF, 0xD8]) { return "image/jpeg" }
        if bytes.starts(with: [0x47, 0x49, 0x46]) { return "image/gif" }
        if bytes.count >= 12, bytes[8...11].elementsEqual([0x57, 0x45, 0x42, 0x50]) { return "image/webp" }
        return "image/png"
    }
}
