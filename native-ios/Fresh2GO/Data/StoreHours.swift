import Foundation

/// Mirrors the web/Android open check. The server (place_order) is the final judge;
/// this only decides how a store looks in the list.
enum StoreHours {
    private static let keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
    private static let athens = TimeZone(identifier: "Europe/Athens") ?? .current

    static func isOpenNow(_ s: Store, now: Date = Date()) -> Bool {
        if s.statusOverride != "open" { return false }
        if let p = s.pauseUntil, let until = parseISO(p), until > now { return false }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = athens
        let comps = cal.dateComponents([.year, .month, .day, .weekday, .hour, .minute], from: now)
        guard let hours = s.openingHours, let weekday = comps.weekday else { return true }
        let today = hours[keys[(weekday - 1) % 7]]
        let nowMin = (comps.hour ?? 0) * 60 + (comps.minute ?? 0)

        // After midnight, yesterday's overnight shift may still be running.
        if let y = hours[keys[(weekday + 5) % 7]], y.enabled != false,
           let o = minutes(y.open), let c = minutes(y.close), c <= o, nowMin < c {
            return true
        }
        guard let t = today else { return true }
        if t.enabled == false { return false }
        if let holidays = s.holidayDates, let y = comps.year, let m = comps.month, let d = comps.day,
           holidays.contains(String(format: "%04d-%02d-%02d", y, m, d)) { return false }
        guard let o = minutes(t.open), let c = minutes(t.close) else { return true }
        if c <= o { return nowMin >= o }
        return nowMin >= o && nowMin < c
    }

    static func todayLabel(_ s: Store, now: Date = Date()) -> String? {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = athens
        guard let wd = cal.dateComponents([.weekday], from: now).weekday,
              let t = s.openingHours?[keys[(wd - 1) % 7]], t.enabled != false,
              let o = t.open, let c = t.close else { return nil }
        return "\(o)–\(c)"
    }

    private static func minutes(_ hhmm: String?) -> Int? {
        guard let hhmm else { return nil }
        let p = hhmm.split(separator: ":").compactMap { Int($0) }
        guard p.count >= 2 else { return nil }
        return p[0] * 60 + p[1]
    }

    private static func parseISO(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: s)
    }
}
