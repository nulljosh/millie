import AppKit
import SwiftUI

// The landing page's pictures of the app (landing/shots): the real views, fed example calls with 555 numbers, drawn in a
// window that never comes on screen. Run ../shots.sh. Nothing here ships in the app.

private final class Parked: NSWindow {
    // A titled window is normally pulled back onto a screen. This one stays where it's put.
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }
}

@main
enum Shots {
    @MainActor static var windows: [NSWindow] = []

    @MainActor static func touch(_ v: NSView) { v.needsDisplay = true; v.subviews.forEach(touch) }

    @MainActor static func main() {
        let out = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ".")
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let defaults = UserDefaults.standard
        defaults.set(true, forKey: "AppleReduceDesktopTinting")
        defaults.set(true, forKey: "lends")
        defaults.set("/Users/joshua/Documents/Code", forKey: "folder")

        let feed = Feed(url: URL(string: "ws://127.0.0.1:9/live")!)  // never started: the calls below are all it sees
        let now = Date().timeIntervalSince1970 * 1000
        func today(_ hour: Int, _ minute: Int) -> Double {
            Calendar.current.date(bySettingHour: hour, minute: minute, second: 0, of: Date())!.timeIntervalSince1970 * 1000
        }
        func line(_ who: String, _ text: String, _ at: Double) -> [String: Any] { ["who": who, "text": text, "at": at] }
        func ended(_ sid: String, _ dir: String, _ who: String, _ at: Double, _ summary: String) -> [String: Any] {
            ["sid": sid, "dir": dir, "who": who, "at": at, "state": "ended", "answered": at + 4000, "ended": at + 95000, "status": "completed", "summary": summary,
             "lines": [line("millie", summary, at + 90000)]]
        }
        let live: [String: Any] = [
            "sid": "CA1", "dir": "in", "who": "+16045550199", "at": now - 55000, "state": "live", "answered": now - 50000,
            "lines": [
                line("millie", "Hi, you've reached Joshua's line. I'm Millie, his AI assistant. How can I help?", now - 49000),
                line("them", "Hi, this is Dave from Fraser Valley Plumbing. Can you tell Joshua we can come Friday at 10 to fix the leak?", now - 30000),
                line("millie", "Friday at 10 for the leak, got it. I'll pass that on right away. What's the best number for you?", now - 12000),
            ],
        ]
        let calls: [[String: Any]] = [
            live,
            ended("CA2", "out", "+16045550163", today(16, 45), "Ordered. One roll for pickup, $15, ready in 15 minutes."),
            ended("CA3", "in", "+16045550127", today(15, 44), "Priya wants a website for her bakery and is free mornings."),
            ended("CA4", "out", "+18005551234", today(14, 9), "They offered $85 a month, down from $120. He has to say yes by Friday."),
        ]
        func json(_ value: Any) -> String { String(data: try! JSONSerialization.data(withJSONObject: value), encoding: .utf8)! }
        feed.take(json(["type": "calls", "calls": calls]))
        feed.take(json(["type": "partial", "sid": "CA1", "text": "Yeah it's 604 555 ..."]))
        guard let call = feed.selected, call.sid == "CA1" else { print("shots: the example calls didn't load"); exit(1) }

        let whole = AnyView(MainView(feed: feed).tint(.brand))
        let one = AnyView(CallView(call: call, partial: feed.partials[call.sid]).background(Color.page).tint(.brand))
        let jobs: [(name: String, size: NSSize, dark: Bool, view: AnyView)] = [
            ("app", NSSize(width: 1000, height: 588), false, whole),
            ("app-dark", NSSize(width: 1000, height: 588), true, whole),
            ("app-phone", NSSize(width: 460, height: 548), false, one),
            ("app-phone-dark", NSSize(width: 460, height: 548), true, one),
        ]
        for (i, job) in jobs.enumerated() {
            let win = Parked(contentRect: NSRect(x: -30000, y: -30000 - CGFloat(i) * 1000, width: job.size.width, height: job.size.height),
                             styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
            win.title = "Millie"
            win.titlebarAppearsTransparent = true
            win.isReleasedWhenClosed = false
            win.appearance = NSAppearance(named: job.dark ? .darkAqua : .aqua)
            win.backgroundColor = job.dark ? NSColor(srgbRed: 0.09, green: 0.094, blue: 0.106, alpha: 1) : .white
            win.contentView = NSHostingView(rootView: job.view)
            win.setContentSize(job.size)
            win.orderBack(nil)
            windows.append(win)
        }
        // Give the views a moment to lay out, then make every window draw: one that is off screen skips it otherwise.
        Task { @MainActor in
            for (job, win) in zip(jobs, windows) {
                // A window's own appearance isn't enough for SwiftUI's colours when the Mac is in the other mode.
                NSApp.appearance = NSAppearance(named: job.dark ? .darkAqua : .aqua)
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                if let frame = win.contentView?.superview { touch(frame) }
                win.display()
                guard let shot = CGWindowListCreateImage(.null, .optionIncludingWindow, CGWindowID(win.windowNumber), [.boundsIgnoreFraming, .bestResolution]),
                      let png = NSBitmapImageRep(cgImage: shot).representation(using: .png, properties: [:]) else { print("shots: couldn't draw \(job.name)"); exit(1) }
                try! png.write(to: out.appendingPathComponent(job.name + ".png"))
                print("shots: \(job.name) \(shot.width)x\(shot.height)")
            }
            exit(0)
        }
        app.run()
    }
}
