import Foundation

@main
struct PageTests {
  static func main() {
    func open(_ width: CGFloat, at x: CGFloat) -> PageLayout {
      PageLayout(width: width, division: CGRect(x: x - 20, y: 0, width: 40, height: 669))
    }

    for x: CGFloat in [475.5, 391.5, 425] {
      let layout = open(867, at: x)
      let root = layout.pane(detail: false, opened: false)
      precondition(root.visible && root.width == 867 && root.x == 0)
      precondition(!layout.pane(detail: true, opened: false).visible)
      let first = layout.pane(detail: false, opened: true)
      let second = layout.pane(detail: true, opened: true)
      precondition(first.visible && second.visible)
      precondition(first.width == x && second.x == x && second.width == 867 - x)
    }

    let sideways = CGRect(x: 0, y: 450, width: 669, height: 40)
    for narrow in [
      PageLayout(width: 382, division: nil), PageLayout(width: 669, division: sideways),
      open(471, at: -4.5), open(767, at: 375.5), open(867, at: 490),
    ] {
      precondition(!narrow.pane(detail: false, opened: true).visible)
      let detail = narrow.pane(detail: true, opened: true)
      precondition(detail.visible && detail.x == 0 && detail.width == narrow.width)
    }

    precondition(PageLayout(width: 900, division: nil).split == 450)
  }
}
