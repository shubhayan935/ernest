import Foundation
import Testing
@testable import ErnestCore

@Test func truncatedLinkPreviewHTMLKeepsUTF8MetadataBeforeTheCut() {
    let head = "<meta property='og:title' content='Bäckerei'>"
    let bytes = Array((head + "🥐").utf8)
    for partial in 1...3 {
        let cut = Data(bytes.prefix(head.utf8.count + partial))
        #expect(LinkPreview.decodeHTML(cut, truncated: true) == head)
    }
    #expect(LinkPreview.decodeHTML(Data(bytes), truncated: false) == head + "🥐")
}

@Test func linkPreviewReadsOpenGraphMetadataFromTheHead() throws {
    let base = try #require(URL(string: "https://example.com/articles/page"))
    let metadata = LinkPreview.metadata(in: """
        <head><!-- <meta property="og:image" content="/comment.png"> -->
        <script>const fake = '<meta property="og:image" content="/script.png">';</script>
        <title>Fallback</title>
        <META content='Bread &amp; Butter &#x1F35E;' PROPERTY="og:title">
        <meta content="../cover.jpg?a=1&amp;b=2" property=og:image>
        </head><body><meta property="og:image:secure_url" content="/body.png"></body>
        """, base: base)
    #expect(metadata.title == "Bread & Butter 🍞")
    #expect(metadata.image?.absoluteString == "https://example.com/cover.jpg?a=1&b=2")
}

@Test func linkPreviewSkipsUnsupportedImageURLsAndFallsBackToPageTitle() throws {
    let base = try #require(URL(string: "https://example.com"))
    let metadata = LinkPreview.metadata(in: """
        <title>Article</title><meta property="og:image" content="file:///photo.jpg">
        <meta name="twitter:image" content="https://user:pass@foo.example/photo.jpg">
        """, base: base)
    #expect(metadata.title == "Article")
    #expect(metadata.image == nil)
}
