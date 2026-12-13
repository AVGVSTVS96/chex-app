import Foundation

@main
struct ReplyCenterTests {
  static func main() {
    func center(_ top: CGFloat, _ bottom: CGFloat, viewport: ClosedRange<CGFloat>? = 100...600)
      -> CGFloat?
    {
      let row = CGRect(x: 0, y: top, width: 320, height: bottom - top)
      return replyCenter(in: row, viewport: viewport, radius: 20)
    }

    precondition(center(200, 280) == 240)
    precondition(center(-900, 300) == 200)
    precondition(center(400, 1800) == 500)
    precondition(center(-900, 1800) == 350)
    precondition(center(-900, 1800, viewport: 100...400) == 250)

    // Slivers at either edge, a cramped viewport, and a row outside the mask.
    precondition(center(-900, 108) == 120)
    precondition(center(592, 1800) == 580)
    precondition(center(100, 110, viewport: 100...130) == 115)
    precondition(center(-900, 100) == nil)
    precondition(center(600, 1800) == nil)
    precondition(center(0, 800, viewport: 100...100) == nil)
    precondition(center(0, 800, viewport: nil) == 400)
  }
}
