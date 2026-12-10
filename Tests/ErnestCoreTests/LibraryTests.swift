import Foundation
import Testing
@Test func staleBodySaveDoesNotReplaceAnnotations() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    let library = try Library(root: root)
    let id = try library.create(markdown: "Draft")
    let comments = [["id": "new-thread", "text": "Keep this"]]
    let marks: [[String: Any]] = [["type": "comment", "from": 1, "to": 6]]
    try library.save(id, markdown: "Draft", previous: "Draft", sidecars: [
        "comments": comments, "marks": marks, "previousAnnotations": ["comments": [], "marks": []],
    ])
    try library.save(id, markdown: "Draft continued", previous: "Draft", sidecars: ["previousAnnotations": [:]])
    #expect(try library.read(id)["comments"] as? [[String: String]] == comments)
    #expect((try library.read(id)["marks"] as? [[String: Any]])?.first?["from"] as? Int == 1)
    #expect(try library.read(id)["markdown"] as? String == "Draft continued")
    let reconciled = try library.save(id, markdown: "Draft saved again", previous: "Draft continued", sidecars: [
        "comments": [], "previousAnnotations": ["comments": []],
    ])
    #expect(reconciled?["comments"] as? [[String: String]] == comments)
    #expect(try library.read(id)["markdown"] as? String == "Draft saved again")
}
@testable import ErnestCore

@Test func pagesStayMarkdownAndMoveWithSidecars() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    let library = try Library(root: root)
    let id = try library.create(title: "Draft")
    let child = try library.create(title: "Child", parent: id, markdown: "Nested")
    let canvas = UUID().uuidString
    let original = "- [ ] Edit draft\n\n**My words**"
    try library.save(id, markdown: original, previous: "", sidecars: [
        "comments": [["text": "Revise this"]],
        "canvases": [canvas: ["nodes": []]],
        "undo": [["text": ""]],
    ])
    #expect(try String(contentsOf: library.url(id), encoding: .utf8) == original)
    let renamed = try library.rename(id, title: "Essay")
    #expect(!library.pages().contains { $0.id == child })
    #expect(library.pages().contains { $0.id == "Essay/Child.md" })
    let deleted = try library.remove(renamed)
    #expect(library.pages().filter(\.trashed).count == 2)
    let restored = try library.restore(deleted)
    let document = try library.read(restored)
    #expect(document["markdown"] as? String == original)
    #expect((document["canvases"] as? [String: Any])?[canvas] != nil)
    #expect((document["comments"] as? [[String: String]])?.first?["text"] == "Revise this")
    try library.checkTask(restored, line: 0)
    #expect((try library.read(restored)["markdown"] as? String)?.hasPrefix("- [x]") == true)
    #expect(throws: LibraryError.conflict) {
        try library.save(restored, markdown: "Conflicting copy", previous: original, sidecars: [:])
    }
}

@Test func hintsPrioritizeWithoutFilteringLexicalResults() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    let library = try Library(root: root)
    _ = try library.create(title: "Orchard", markdown: "Apple and pear")
    let id = try library.create(title: "Draft")
    try library.save(id, markdown: "Chapter text", previous: "", sidecars: ["comments": [["text": "Add an apple"]]])
    let index = try SearchIndex(at: root.appendingPathComponent(".search.sqlite"))
    index.rebuild(library)
    var hint = parseHint("discussion")
    hint.filter = HintFilter(kinds: ["comment"], author: "none", todo_state: "any")
    let results = index.search("apple", hint: hint)
    #expect(results.first?.kind == "comment")
    #expect(results.contains { $0.title == "Orchard" && $0.kind == "passage" })
}

@Test func datesAreParsedBeforeContentHints() throws {
    let format = ISO8601DateFormatter()
    let date = try #require(format.date(from: "2026-12-09T22:00:00Z"))
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = try #require(TimeZone(secondsFromGMT: 0))
    let hint = parseHint("comments created last week", now: date, calendar: calendar)
    #expect(hint.remainder == "comments")
    #expect(hint.range?.field == "created")
    #expect(hint.range?.start == format.date(from: "2026-11-30T00:00:00Z"))
    #expect(hint.range?.end == format.date(from: "2026-12-07T00:00:00Z"))
}

@Test func passageIndexOmitsEmptyMarkdownBlocksAndDecodesEntities() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    let library = try Library(root: root)
    try library.create(title: "Draft", markdown: "&nbsp;\n&#160;\n&#xA0;\n---\nTea &amp; toast")
    let index = try SearchIndex(at: root.appendingPathComponent(".search.sqlite"))
    index.rebuild(library)
    let hits = index.search("", hint: parseHint("last week"))
    #expect(hits.filter { $0.kind == "passage" }.map(\.passage) == ["Tea & toast"])
}
