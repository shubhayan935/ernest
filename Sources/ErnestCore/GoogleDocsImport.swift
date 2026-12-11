import Foundation

public struct GoogleDocsBundle: Sendable {
    public let root: GoogleDoc
    public let linked: [GoogleDoc]
    public let images: [URL: String]
}

public enum GoogleDocsImport {
    public static let maxImageBytes = 8 * 1024 * 1024

    /// Fetches the document, the documents it links to directly, and every image as a data URL.
    public static func fetch(_ link: String,
                             document: @Sendable (String) async throws -> Data,
                             image: @Sendable (URL) async throws -> (Data, String?)) async throws -> GoogleDocsBundle {
        guard let id = GoogleDocs.documentID(in: link) else { throw GoogleDocsError.notADocument }
        let root = try parse(await document(id))
        var linked: [GoogleDoc] = []
        for linkedID in root.linkedDocumentIDs {
            if let doc = try? parse(await document(linkedID)) { linked.append(doc) }
        }
        var images: [URL: String] = [:]
        for url in Set(([root] + linked).flatMap { $0.tabs.flatMap(allImages) }) {
            guard let (data, type) = try? await image(url), !data.isEmpty, data.count <= maxImageBytes else { continue }
            let mime = type.flatMap { $0.hasPrefix("image/") ? $0.split(separator: ";")[0].trimmingCharacters(in: .whitespaces) : nil } ?? sniff(data)
            images[url] = "data:\(mime);base64,\(data.base64EncodedString())"
        }
        return GoogleDocsBundle(root: root, linked: linked, images: images)
    }

    /// Writes the bundle as a page (tabs and linked documents become subpages) and returns the page id of `tab`, or the root.
    public static func write(_ bundle: GoogleDocsBundle, parent: String?, tab: String? = nil, to library: Library) throws -> String {
        var pages: [String: String] = [:]
        var bodies: [(page: String, tab: GoogleDocTab)] = []
        func place(_ doc: GoogleDoc, parent: String?) throws -> String {
            guard let first = doc.tabs.first else { throw GoogleDocsError.empty }
            let page = try library.create(title: doc.title, parent: parent)
            pages[key(doc.id, nil)] = page
            func addTab(_ tab: GoogleDocTab, page: String) throws {
                pages[key(doc.id, tab.id)] = page
                bodies.append((page, tab))
                for child in tab.children { try addTab(child, page: try library.create(title: child.title, parent: page)) }
            }
            try addTab(first, page: page)
            for tab in doc.tabs.dropFirst() { try addTab(tab, page: try library.create(title: tab.title, parent: page)) }
            return page
        }
        let root = try place(bundle.root, parent: parent)
        for doc in bundle.linked { _ = try place(doc, parent: root) }
        for (page, tab) in bodies {
            let markdown = GoogleDocs.resolve(tab.markdown) { target in
                if target.hasPrefix(GoogleDocs.imageScheme) {
                    let url = tab.images[String(target.dropFirst(GoogleDocs.imageScheme.count))]
                    return url.map { bundle.images[$0] ?? $0.absoluteString } ?? ""
                }
                if target.hasPrefix(GoogleDocs.tabScheme) {
                    let parts = target.dropFirst(GoogleDocs.tabScheme.count).split(separator: "/", maxSplits: 1).map(String.init)
                    guard parts.count == 2 else { return nil }
                    return (pages[key(parts[0], parts[1])] ?? pages[key(parts[0], nil)]).map(pageLink)
                        ?? "https://docs.google.com/document/d/\(parts[0])/edit?tab=\(parts[1])"
                }
                guard let doc = GoogleDocs.documentID(in: target) else { return nil }
                let tab = GoogleDocs.tabID(in: target)
                return (tab.flatMap { pages[key(doc, $0)] } ?? pages[key(doc, nil)]).map(pageLink)
            }
            try Data(markdown.utf8).write(to: try library.url(page), options: [.atomic])
        }
        return tab.flatMap { pages[key(bundle.root.id, $0)] } ?? root
    }

    public static func pageLink(_ page: String) -> String {
        var allowed = CharacterSet.urlPathAllowed
        allowed.remove(charactersIn: "()")
        return "ernest://page/" + (page.addingPercentEncoding(withAllowedCharacters: allowed) ?? page)
    }

    private static func key(_ doc: String, _ tab: String?) -> String { doc + "#" + (tab ?? "") }

    private static func allImages(_ tab: GoogleDocTab) -> [URL] {
        Array(tab.images.values) + tab.children.flatMap(allImages)
    }

    private static func parse(_ data: Data) throws -> GoogleDoc {
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw GoogleDocsError.unreadable }
        let doc = GoogleDocs.parse(json)
        guard !doc.id.isEmpty else { throw GoogleDocsError.unreadable }
        return doc
    }

    private static func sniff(_ data: Data) -> String {
        let bytes = [UInt8](data.prefix(12))
        if bytes.starts(with: [0x89, 0x50, 0x4E, 0x47]) { return "image/png" }
        if bytes.starts(with: [0xFF, 0xD8]) { return "image/jpeg" }
        if bytes.starts(with: [0x47, 0x49, 0x46]) { return "image/gif" }
        if bytes.count >= 12, bytes[8...11].elementsEqual([0x57, 0x45, 0x42, 0x50]) { return "image/webp" }
        return "image/png"
    }
}

public enum GoogleDocsError: LocalizedError, Equatable {
    case notADocument, unreadable, empty

    public var errorDescription: String? {
        switch self {
        case .notADocument: "That isn’t a Google Docs link."
        case .unreadable: "Ernest couldn’t read that Google Doc."
        case .empty: "That Google Doc is empty."
        }
    }
}
