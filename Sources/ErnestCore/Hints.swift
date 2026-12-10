import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

public struct Hint {
    public let remainder: String
    public let range: TimeRange?
    public var filter: HintFilter?
}

public struct TimeRange {
    public let start: Date
    public let end: Date
    public let field: String
}

public struct HintFilter: Codable {
    public let kinds: [String]
    public let author: String
    public let todo_state: String
}

public func parseHint(_ hint: String, now: Date = .now, calendar: Calendar = .current) -> Hint {
    let space = CharacterSet.whitespacesAndNewlines
    let h = " " + hint.lowercased().replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression) + " "
    let today = calendar.startOfDay(for: now)
    let year = calendar.component(.year, from: today)
    let month = calendar.component(.month, from: today)
    func add(_ days: Int, to date: Date = today) -> Date {
        calendar.date(byAdding: .day, value: days, to: date) ?? date
    }
    let weekday = (calendar.component(.weekday, from: today) + 5) % 7
    let monday = add(-weekday)
    let first = add(1 - calendar.component(.day, from: today))
    let months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    let weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    let numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"]
    func n(_ value: String) -> Int {
        min(10_000, Int(value) ?? numbers.firstIndex(of: value) ?? ["a": 1, "an": 1, "couple": 2, "few": 3][value] ?? 1)
    }
    func date(_ y: Int, _ m: Int, _ d: Int) -> Date? {
        guard let date = calendar.date(from: DateComponents(year: y, month: m, day: d)),
              calendar.component(.day, from: date) == d, calendar.component(.month, from: date) == m else { return nil }
        return date
    }
    func monthDay(_ name: String, _ day: Int) -> Date? {
        guard let index = months.firstIndex(of: String(name.prefix(3))) else { return nil }
        let m = index + 1
        return date(m <= month ? year : year - 1, m, day)
    }
    func previousWeekday(_ name: String) -> Date {
        let delta = (weekday - (weekdays.firstIndex(of: String(name.prefix(3))) ?? 0) + 7) % 7
        return add(delta == 0 ? -7 : -delta)
    }
    let num = #"(\d+|"# + (numbers + ["a", "an", "couple", "few"]).joined(separator: "|") + ")"
    let wd = #"(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|rsday|urday)?"#
    let mo = #"(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*"#
    typealias Rule = (String, ([String]) -> (Date, Date)?)
    let rules: [Rule] = [
        (#"\b(today and yesterday|yesterday and today)\b"#, { _ in (add(-1), today) }),
        (#"\b(today|tonight|this (morning|afternoon|evening))\b"#, { _ in (today, today) }),
        (#"\b(yesterday|yday|yest)\b"#, { _ in (add(-1), add(-1)) }),
        (#"\b(last|past) "# + num + #" (hours?|days?|weeks?|months?)\b"#, { values in
            let count = n(values[2])
            let unit = values[3].first
            let days = unit == "h" ? max(1, (count + 23) / 24) : count * (unit == "w" ? 7 : unit == "m" ? 30 : 1)
            return (add(1 - days), today)
        }),
        (#"\b"# + num + #" (days?|weeks?) ago\b"#, { values in
            let count = n(values[1])
            if values[2].hasPrefix("week") { return (add(-7 * count, to: monday), add(6 - 7 * count, to: monday)) }
            return (add(-count), add(-count))
        }),
        (#"\bpast (week|7 days)\b"#, { _ in (add(-6), today) }),
        (#"\bpast month\b"#, { _ in (add(-29), today) }),
        (#"\bthis week\b"#, { _ in (monday, today) }),
        (#"\blast week\b"#, { _ in (add(-7, to: monday), add(-1, to: monday)) }),
        (#"\bthis month\b"#, { _ in (first, today) }),
        (#"\blast month\b"#, { _ in
            let end = add(-1, to: first)
            return (add(1 - calendar.component(.day, from: end), to: end), end)
        }),
        (#"\bthis year\b"#, { _ in date(year, 1, 1).map { ($0, today) } }),
        (#"\blast year\b"#, { _ in
            guard let start = date(year - 1, 1, 1), let end = date(year - 1, 12, 31) else { return nil }
            return (start, end)
        }),
        (#"\bsince "# + wd + #"\b"#, { (previousWeekday($0[1]), today) }),
        (#"\b(last|on|this past)? ?"# + wd + #"\b"#, { (previousWeekday($0[2]), previousWeekday($0[2])) }),
        (#"\bbetween "# + mo + #" (\d{1,2})(?:st|nd|rd|th)? and (?:"# + mo + #" )?(\d{1,2})(?:st|nd|rd|th)?\b"#, {
            guard let start = monthDay($0[1], n($0[2])),
                  let end = monthDay($0[3].isEmpty ? $0[1] : $0[3], n($0[4])), start <= end else { return nil }
            return (start, end)
        }),
        (#"\b"# + mo + #" (\d{1,2})(?:st|nd|rd|th)?\b"#, { monthDay($0[1], n($0[2])).map { ($0, $0) } }),
        (#"\b(\d{1,2})(?:st|nd|rd|th)? "# + mo + #"\b"#, { monthDay($0[2], n($0[1])).map { ($0, $0) } }),
        (#"\b(january|february|march|april|june|july|august|september|october|november|december|jan|feb|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b"#, {
            guard let start = monthDay($0[1], 1), let next = calendar.date(byAdding: .month, value: 1, to: start) else { return nil }
            return (start, add(-1, to: next))
        }),
    ]
    for (pattern, resolve) in rules {
        guard let regex = try? NSRegularExpression(pattern: pattern),
              let match = regex.firstMatch(in: h, range: NSRange(h.startIndex..., in: h)),
              let range = Range(match.range, in: h) else { continue }
        let values = (0..<match.numberOfRanges).map { idx in Range(match.range(at: idx), in: h).map { String(h[$0]) } ?? "" }
        guard let (start, end) = resolve(values) else { continue }
        var rest = h
        rest.replaceSubrange(range, with: " ")
        let created = #"\b(created|made|new|started|added)\b"#
        let field = rest.range(of: created, options: .regularExpression) == nil ? "edited" : "created"
        rest = rest.replacingOccurrences(of: created + #"|\b(edited|modified|updated|changed|touched)\b"#, with: " ", options: .regularExpression)
        rest = rest.trimmingCharacters(in: space).replacingOccurrences(of: #"^(from|in|on|during|over|within|since|the|of|at)\b|\b(from|in|on|during|over|within|since|the|of|at)$"#, with: "", options: .regularExpression)
        rest = rest.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression).trimmingCharacters(in: space)
        return Hint(remainder: rest, range: TimeRange(start: start, end: add(1, to: end), field: field))
    }
    return Hint(remainder: hint.lowercased().trimmingCharacters(in: space), range: nil)
}

public func guideHint(_ remainder: String) async -> HintFilter? {
#if canImport(FoundationModels)
    if #available(macOS 26, *), !remainder.isEmpty, SystemLanguageModel.default.isAvailable {
        func options(_ values: [String], _ name: String) -> DynamicGenerationSchema {
            DynamicGenerationSchema(name: name, anyOf: values)
        }
        let format = DynamicGenerationSchema(name: "HintFilter", properties: [
            .init(name: "kinds", schema: DynamicGenerationSchema(arrayOf: options(["page", "comment", "todo", "canvas", "code"], "Kind"))),
            .init(name: "author", description: "me, a lowercase first name, or none", schema: DynamicGenerationSchema(type: String.self)),
            .init(name: "todo_state", schema: options(["any", "done", "open"], "TodoState")),
        ])
        guard let schema = try? GenerationSchema(root: format, dependencies: []) else { return nil }
        let session = LanguageModelSession(instructions: """
        You label the words a user typed in [brackets] in a notes app's search. The app has already removed any time words and handles dates itself. Most hints ask for only one thing: fill in only what the words say and leave everything else at "none", "any" or [].

        kinds: content types the words name, read by meaning, including misspellings, plurals and other languages. A person or a topic alone is not a content type, so [my stuff] or [apple] have kinds [].
        - page: documents, notes, pages, docs
        - comment: comments, discussion, replies, threads, chat, what someone said
        - todo: tasks, todos, checklists
        - canvas: drawings, diagrams, whiteboards, sketches, canvases
        - code: code blocks, snippets

        author: "me" only when the words say my, mine, I or me; a person's first name in lowercase only if the words name one; else "none".
        todo_state: "done" for done or completed todos, "open" for open or unfinished ones, else "any".
        """)
        if let response = try? await session.respond(to: "[\(remainder)]", schema: schema, options: .init(sampling: .greedy)) {
            return try? JSONDecoder().decode(HintFilter.self, from: Data(response.content.jsonString.utf8))
        }
    }
#endif
    return nil
}
