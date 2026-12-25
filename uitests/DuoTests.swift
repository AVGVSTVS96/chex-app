import XCTest

// Plays a tap script (scripts/duo-taps by default, or the file scripts/duo tap is given) on the
// installed chex app, one command a line:
//   launch <url>          starts the app afresh from a link, and waits until it has drawn and loaded
//   relaunch              quits and starts the app without a link
//   text-size <category>  the same, at that iOS text size until the next launch (AccessibilityL, XXXL)
//   open <url>            opens a link in the running app
//   tap <query>           taps the element whose id is the query, or whose label holds it; with the
//                         keyboard up, in the middle of what shows of it above the keyboard
//   tap-at <x> <y>        taps that point of the window
//   hold <query>          holds a finger on that element, as to select its text
//   swipe-back <query>    drags from that element across the screen, the way an edge swipe goes
//   swipe-edge            drags right from just inside the window's left edge
//   swipe-left <query>    swipes left across the row, pager or list holding that element: a row's swipe
//                         actions, a pager's next page
//   drag <query> <dx>     drags that element itself dx points sideways and lets go: a message's swipe to
//                         reply (right) or dismiss (left)
//   scroll <query>        swipes up that list, or the list holding that element, so its rows run
//                         under the bars
//   reveal <query>        swipes the list in that element's column slowly until the element sits in the
//                         middle half of the window, out from under a page's foot
//   shoot <name>          holds still while scripts/duo screenshots the screen as <name>
//   snap <name>           has it screenshot right away and goes on, to catch what moves (two snaps a
//                         wait 0.1 apart are shot about 100 ms apart)
//   wait <seconds>        waits
//   settle                waits until scripts/duo sees the screen hold still (3 s at most), as after a
//                         swipe or a change of Split View
//   pose <pose>           has scripts/duo turn or fold the Duo there, without relaunching the app
//   pose-burst <pose>     the same, with three shots as fast as they come once the hinge lands
//   frame <query>         notes where accessibility puts that element
//   selected <query>      checks the element is selected; unselected checks it isn't
//   type <query> <text>   taps the element and types the text on the software keyboard
//   above-keyboard <query> checks the keyboard is up and the element shows whole above it
//   above <id> <id>       checks the first element is visible above the second
//   at-fold <id>          checks the rightmost visible scroll view with this id starts at the fold
//                         on the fullscreen upright Duo
//   apart <query> <query> checks the two elements don't overlap
//   mark <query>          remembers the element's frame; still <query> checks it hasn't moved or resized
//   swipe-down <query>    drags from the element down to the screen's foot, the way you pull a keyboard away
//   no-keyboard [name]    checks the keyboard has gone, naming the step in its failure
//   tree <name>           keeps the accessibility tree as it is now, as <name>
//   inactive <id>         checks that no element with this id accepts a tap, including mounted offscreen pages
//   once <label>          checks exactly one element has that label
//   absent <id>           checks no element has that id
//   chex down|up           take Chex offline or restore it
//   system <label>        taps that button on a system alert, like a permission's Allow, if one shows
// A line whose element isn't there fails and is skipped, and the script goes on. The
// accessibility tree at the end is kept beside the shots too.
final class DuoTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.shahidy.chexapp")
    var marked: [String: CGRect] = [:]
    private var currentPose = ""
    private var currentAppearance = ""
    private var hasBegun = false
    private var filming = false
    private var firstLaunch = true
    private var keepTrees = false

    override func setUp() {
        // scripts/duo acts on each line as it's printed, so none may wait in a buffer.
        setvbuf(stdout, nil, _IONBF, 0)
        continueAfterFailure = ProcessInfo.processInfo.environment["DUO_FAST_FAIL"] != "1"
        filming = ProcessInfo.processInfo.environment["DUO_VIDEO"] == "1"
        keepTrees = ProcessInfo.processInfo.environment["DUO_KEEP_TREES"] == "1"
        if ProcessInfo.processInfo.environment["DUO_WARM_INSTALL"] == "1" {
            firstLaunch = false
        }
    }

    override func tearDown() {
        if keepTrees || testRun?.hasSucceeded == false {
            keepTree(nil)
        }
    }

    private func keepTree(_ name: String?) {
        let base = name.map { "tree-\($0)" } ?? "tree"
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = currentPose.isEmpty ? base : "\(currentPose)-\(base)-\(currentAppearance)"
        tree.lifetime = .keepAlways
        add(tree)
    }

    private func loadScript() throws -> String {
        if let path = ProcessInfo.processInfo.environment["DUO_TAPS_FILE"], !path.isEmpty {
            return try String(contentsOfFile: path, encoding: .utf8)
        }
        return try XCTUnwrap(ProcessInfo.processInfo.environment["DUO_TAPS"], "no tap script")
    }

    private func firstCommand(after index: Int, in lines: [Substring]) -> String? {
        for i in (index + 1)..<lines.count {
            let trimmed = lines[i].trimmingCharacters(in: .whitespaces)
            if trimmed.isEmpty || trimmed.hasPrefix("#") { continue }
            return trimmed.split(separator: " ", maxSplits: 1).first.map(String.init)
        }
        return nil
    }

    private func launchIfNeeded(nextCommand: String?) {
        guard nextCommand != "launch" && nextCommand != "begin" else { return }
        app.terminate()
        app.launch()
    }

    func testScript() throws {
        let script = try loadScript()
        let lines = script.split(separator: "\n", omittingEmptySubsequences: false)
        var settled = false

        // Legacy single-pose invocation without `begin` directives.
        if firstCommand(after: -1, in: lines) != "begin" {
            switch ProcessInfo.processInfo.environment["DUO_TURN"] {
            case "landscape-right": XCUIDevice.shared.orientation = .landscapeRight
            case "portrait": XCUIDevice.shared.orientation = .portrait
            default: break
            }
            launchIfNeeded(nextCommand: firstCommand(after: -1, in: lines))
        }

        for (index, raw) in lines.enumerated() {
            let line = raw.trimmingCharacters(in: .whitespaces)
            guard !line.isEmpty, !line.hasPrefix("#") else { continue }
            let words = line.split(separator: " ", maxSplits: 1).map(String.init)
            guard let command = words.first else { continue }
            let argument = words.count > 1 ? words[1] : ""
            if command != "begin" { print("duo-line \(line)") }
            switch command {
            case "begin":
                if hasBegun && keepTrees { keepTree(nil) }
                hasBegun = true
                let parts = argument.split(separator: " ").map(String.init)
                currentPose = parts.count > 0 ? parts[0] : ""
                currentAppearance = parts.count > 1 ? parts[1] : ""
                marked = [:]
                settled = false
                print("duo-begin \(currentPose) \(currentAppearance)")
                waitForDuo()
                if parts.count > 2 {
                    switch parts[2] {
                    case "landscape-right": XCUIDevice.shared.orientation = .landscapeRight
                    case "portrait": XCUIDevice.shared.orientation = .portrait
                    default: break
                    }
                }
                launchIfNeeded(nextCommand: firstCommand(after: index, in: lines))
            case "launch", "relaunch", "text-size":
                if command == "launch" {
                    print("duo-launch \(argument)")
                    waitForDuo()
                } else {
                    app.terminate()
                    app.launchArguments = command == "text-size"
                        ? ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategory\(argument)"] : []
                    app.launch()
                }
                XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20), "\(argument) didn't open the app")
                // Let the fresh process initialize its accessibility server before querying it, avoiding a ~3 s IPC retry stall.
                usleep(600_000)
                // In front isn't drawn: every screen of the app has buttons once it has drawn.
                XCTAssertTrue(waitUntil(timeout: 20, interval: 250_000) { app.buttons.firstMatch.exists }, "\(argument) drew nothing in 20 s")
                // Give fetches/sheets a beat to mount a spinner if they're still loading, then wait for it to clear and for the orb / first paint.
                // The very first launch after a fresh install also compiles the orb's Metal shader pipeline.
                usleep(300_000)
                _ = waitUntil(timeout: 15, interval: 200_000) { !app.activityIndicators.firstMatch.exists }
                usleep(firstLaunch ? 1_600_000 : 800_000)
                firstLaunch = false
                settled = true
            case "open":
                app.open(try XCTUnwrap(URL(string: argument)))
                settled = false
            case "tap":
                element(argument).map { tap($0, argument) }
                settled = false
            case "tap-at":
                let point = argument.split(separator: " ").compactMap { Double($0) }
                touch()
                app.windows.firstMatch.coordinate(withNormalizedOffset: .zero)
                    .withOffset(CGVector(dx: point[0], dy: point[1])).tap()
                settled = false
            case "hold":
                if let found = element(argument) {
                    touch()
                    found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 1)
                }
                settled = false
            case "swipe-back":
                if let found = element(argument) {
                    touch()
                    found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
                        .press(forDuration: 0.05, thenDragTo: app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.5)))
                    settled = false
                }
            case "swipe-edge":
                let middle = app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
                touch()
                middle.withOffset(CGVector(dx: 8, dy: 0))
                    .press(forDuration: 0.05, thenDragTo: middle.withOffset(CGVector(dx: 300, dy: 0)))
                settled = false
            case "swipe-left":
                element(argument).map { touch(); holder($0, rows: true).swipeLeft() }
                settled = false
            case "drag":
                let parts = argument.split(separator: " ").map(String.init)
                let query = parts.dropLast().joined(separator: " ")
                if let dx = parts.last.flatMap(Double.init), let found = element(query) {
                    touch()
                    let from = found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
                    from.press(forDuration: 0.05, thenDragTo: from.withOffset(CGVector(dx: dx, dy: 0)))
                    settled = false
                }
            case "scroll":
                element(argument).map { found in
                    let list = [XCUIElement.ElementType.collectionView, .scrollView].contains(found.elementType) ? found : holder(found, rows: false)
                    touch()
                    list.swipeUp()
                }
                settled = false
            case "reveal":
                for _ in 0..<4 {
                    guard let found = element(argument) else { break }
                    let window = app.windows.firstMatch
                    let shift = found.frame.midY - window.frame.midY
                    if abs(shift) < window.frame.height / 4 { break }
                    // Held at the end of a slow drag, a list moves as far as the finger did and no further.
                    let middle = window.coordinate(withNormalizedOffset: CGVector(dx: (found.frame.midX - window.frame.minX) / window.frame.width, dy: 0.5))
                    let step = max(-window.frame.height * 0.4, min(window.frame.height * 0.4, shift))
                    touch()
                    middle.press(forDuration: 0.1, thenDragTo: middle.withOffset(CGVector(dx: 0, dy: -step)), withVelocity: .slow, thenHoldForDuration: 0.5)
                    usleep(500_000)
                }
                settled = false
            case "shoot":
                if filming {
                    sleep(1)
                } else if !settled {
                    usleep(450_000)
                }
                print("duo-step \(argument)")
                waitForDuo()
                settled = true
            case "pose", "pose-burst":
                if filming {
                    sleep(1)
                } else if !settled {
                    usleep(250_000)
                }
                print("duo-\(command == "pose" ? "pose" : "burst") \(argument)")
                waitForDuo()
                settled = false
            case "settle":
                print("duo-settle")
                waitForDuo()
                settled = true
            case "snap": print("duo-snap \(argument)")
            case "chex":
                print("duo-chex \(argument)")
                waitForDuo()
            case "tree": keepTree(argument)
            case "system":
                let button = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons[argument]
                if waitUntil(timeout: 5, interval: 150_000) { button.exists } {
                    button.tap()
                    settled = false
                } else {
                    print("duo-frame no system alert with \(argument)")
                }
            case "inactive":
                let matches = app.descendants(matching: .any).matching(identifier: argument)
                XCTAssertTrue(waitUntil(timeout: 3, interval: 100_000) {
                    !matches.allElementsBoundByIndex.contains { $0.isHittable && $0.isEnabled }
                }, "\(argument) is still interactive")
            case "once":
                let matches = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", argument))
                XCTAssertTrue(waitUntil(timeout: 3) { matches.count == 1 }, "expected one \(argument), found \(matches.count)")
            case "absent":
                XCTAssertTrue(waitUntil(timeout: 3, interval: 100_000) { !app.descendants(matching: .any)[argument].exists }, "\(argument) is there")
            case "frame": element(argument).map { print("duo-frame \(argument) \($0.frame)") }
            case "wait":
                usleep(UInt32((Double(argument) ?? 1) * 1_000_000))
                settled = true
            case "selected": element(argument).map { XCTAssertTrue($0.isSelected, "\(argument) isn't selected") }
            case "unselected": element(argument).map { XCTAssertFalse($0.isSelected, "\(argument) is still selected") }
            case "type":
                let parts = argument.split(separator: " ", maxSplits: 1).map(String.init)
                guard let field = element(parts[0]) else { break }
                touch()
                // A second tap on a field that already has the keyboard opens iOS's edit menu
                // (Paste, AutoFill) over the screen, which a person typing never sees.
                if (field.value(forKey: "hasKeyboardFocus") as? Bool) != true { field.tap() }
                field.typeText(parts.count > 1 ? parts[1] : "")
                settled = false
            case "above-keyboard":
                let keyboard = app.keyboards.firstMatch
                XCTAssertTrue(waitUntil(timeout: 5, interval: 150_000) { keyboard.exists }, "the keyboard isn't up")
                guard let frame = element(argument)?.frame else { break }
                XCTAssertLessThanOrEqual(frame.maxY, keyboard.frame.minY, "\(argument) ends \(frame.maxY) under the keyboard's top \(keyboard.frame.minY)")
                XCTAssertGreaterThanOrEqual(frame.minY, app.windows.firstMatch.frame.minY, "\(argument) starts above the screen")
            case "swipe-down":
                if let found = element(argument) {
                    touch()
                    found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3))
                        .press(forDuration: 0.05, thenDragTo: app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)))
                    settled = false
                }
            case "no-keyboard":
                let keyboard = app.keyboards.firstMatch
                if !waitUntil(timeout: 5, interval: 150_000) { !keyboard.exists } {
                    let focused = app.descendants(matching: .any).matching(NSPredicate(format: "hasKeyboardFocus == true")).firstMatch
                    XCTFail("\(argument.isEmpty ? "" : "\(argument): ")the keyboard is still up at \(keyboard.frame) in a \(app.windows.firstMatch.frame) window; focused: \(focused.exists ? focused.identifier : "nothing")")
                }
            case "above":
                let names = argument.split(separator: " ").map(String.init)
                guard let upper = element(names[0])?.frame, let lower = element(names[1])?.frame else { break }
                XCTAssertTrue(app.windows.firstMatch.frame.contains(upper), "\(names[0]) is off screen at \(upper)")
                XCTAssertLessThanOrEqual(upper.maxY, lower.minY, "\(names[0]) \(upper) reaches under \(names[1]) \(lower)")
            case "at-fold":
                // The full display is centered on the fold. The tab's content area isn't.
                let screen = app.windows.firstMatch.frame
                let panes = app.scrollViews.matching(identifier: argument).allElementsBoundByIndex
                    .map(\.frame).filter { screen.contains(CGPoint(x: $0.midX, y: $0.midY)) }
                let right = try XCTUnwrap(panes.max { $0.minX < $1.minX }, "No visible \(argument)")
                XCTAssertEqual(right.minX, screen.midX, accuracy: 1, "\(argument) \(right) misses the fold in \(screen)")
            case "apart":
                let names = argument.split(separator: " ").map(String.init)
                guard let one = element(names[0])?.frame, let other = element(names[1])?.frame else { break }
                XCTAssertFalse(one.intersects(other), "\(names[0]) \(one) overlaps \(names[1]) \(other)")
            case "mark": marked[argument] = element(argument)?.frame
            case "still":
                guard let was = marked[argument] else {
                    XCTFail("\(argument) wasn't marked")
                    break
                }
                guard let now = element(argument)?.frame else { break }
                XCTAssertEqual(now.minY, was.minY, accuracy: 1, "\(argument) moved from \(was) to \(now)")
                XCTAssertEqual(now.minX, was.minX, accuracy: 1, "\(argument) moved from \(was) to \(now)")
                XCTAssertEqual(now.width, was.width, accuracy: 1, "\(argument) resized from \(was) to \(now)")
                XCTAssertEqual(now.height, was.height, accuracy: 1, "\(argument) resized from \(was) to \(now)")
            default: XCTFail("unknown tap command: \(line)")
            }
        }
    }

    // Polls right away instead of XCTest's waitForExistence / predicate expectations, which always
    // sleep a full second before their first check even when the condition already holds.
    private func waitUntil(timeout: TimeInterval, interval: useconds_t = 100_000, _ condition: () -> Bool) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        while true {
            if condition() { return true }
            if Date() >= deadline { return false }
            usleep(interval)
        }
    }

    // Pages that have left stay in the tree off screen, so the first match on screen wins, one named
    // by the query before one that only mentions it, whole if one is. Which are on screen comes from one snapshot of the tree, since a live list can change
    // between reading a match's place and touching it, and asking a live element whether it can be
    // touched fails the run when its frame has just gone.
    private func element(_ query: String) -> XCUIElement? {
        let matches = app.descendants(matching: .any).matching(predicate(for: query))
        var foundTree: XCUIElementSnapshot?
        let found = waitUntil(timeout: 10, interval: 150_000) {
            guard matches.firstMatch.exists else { return false }
            if let tree = try? app.snapshot() {
                if !matching(query, in: tree).isEmpty {
                    foundTree = tree
                    return true
                }
                return false
            }
            return true
        }
        guard found else {
            XCTFail("nothing matches \(query), so its line was skipped")
            return nil
        }
        guard let tree = foundTree else { return matches.firstMatch }
        let screen = tree.children.first(where: { $0.elementType == .window })?.frame ?? app.windows.firstMatch.frame
        let onScreen = matching(query, in: tree).enumerated()
            .filter { screen.contains(CGPoint(x: $0.element.frame.midX, y: $0.element.frame.midY)) }
        // "Working" means the tab "Working 5" before a row that reads "Working: Telegram…".
        let named = onScreen.filter { $0.element.identifier == query || $0.element.label == query || $0.element.label.hasPrefix(query + " ") }
        let pick = (named.isEmpty ? onScreen : named).first { screen.contains($0.element.frame) } ?? onScreen.first
        // An element found by its id is asked for by that id: among everything whose label merely holds
        // the query ("Nightly backup" holds "back"), the query's order isn't the snapshot's.
        if let pick, pick.element.identifier == query {
            let before = matching(query, in: tree)[..<pick.offset].filter { $0.identifier == query }.count
            return app.descendants(matching: .any).matching(identifier: query).element(boundBy: before)
        }
        return pick.map { matches.element(boundBy: $0.offset) } ?? matches.firstMatch
    }

    // The elements under a snapshot (itself excluded) that match the query, in the order a query finds them.
    private func matching(_ query: String, in tree: XCUIElementSnapshot) -> [XCUIElementSnapshot] {
        tree.children.flatMap { child in
            (child.identifier == query || child.label.contains(query) ? [child] : []) + matching(query, in: child)
        }
    }

    // With the keyboard up, XCUITest's own tap can land on the keyboard even for a view drawn wholly
    // above it (a thread's messages, on its side), so it taps the middle of what shows of the view
    // above the keyboard instead. Anything else, like a row scrolled off screen, XCUITest scrolls to.
    private func tap(_ element: XCUIElement, _ query: String) {
        let keyboard = app.keyboards.firstMatch
        let keyboardUp = keyboard.exists
        guard keyboardUp else {
            touch()
            element.tap()
            return
        }
        let window = app.windows.firstMatch
        var shows = element.frame.intersection(window.frame)
        shows.size.height = max(0, min(shows.height, keyboard.frame.minY - shows.minY))
        guard !shows.isEmpty else {
            touch()
            element.tap()
            return
        }
        print("duo-frame tapped \(query) at (\(shows.midX), \(shows.midY)) of \(element.frame), keyboard at \(keyboard.frame.minY)")
        touch()
        window.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: shows.midX, dy: shows.midY)).tap()
    }

    // Waits until scripts/duo has shot or posed what was just asked: it touches <DUO_SYNC>/<n> for
    // the nth, in a folder on the Mac the simulator reads directly.
    private var asked = 0
    private func waitForDuo() {
        asked += 1
        let done = (ProcessInfo.processInfo.environment["DUO_SYNC"] ?? "") + "/\(asked)"
        let deadline = Date().addingTimeInterval(120)
        while !FileManager.default.fileExists(atPath: done) && Date() < deadline { usleep(20_000) }
        XCTAssertTrue(FileManager.default.fileExists(atPath: done), "scripts/duo didn't finish step \(asked) in 2 minutes")
    }

    // Marks the moment a finger lands, in ms on the Mac's clock, so a filmed run knows where each
    // move starts.
    private func touch() {
        print("duo-touch \(Int(Date().timeIntervalSince1970 * 1000))")
    }

    // The smallest list or scroll view under the element, or with rows the smallest row too.
    private func holder(_ inside: XCUIElement, rows: Bool) -> XCUIElement {
        let point = CGPoint(x: inside.frame.midX, y: inside.frame.midY)
        let around = (app.collectionViews.allElementsBoundByIndex + app.scrollViews.allElementsBoundByIndex
            + (rows ? app.cells.allElementsBoundByIndex : []))
            .filter { $0.frame.contains(point) }
        return around.min { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height } ?? inside
    }

    private func predicate(for query: String) -> NSPredicate {
        NSPredicate(format: "identifier == %@ OR label CONTAINS %@", query, query)
    }
}
