import Foundation

// Coordinates are local to the page host. A fold that only one page fits across
// must not fall back to splitting the window down a different line.
struct PageLayout {
  let width: CGFloat
  let split: CGFloat?

  init(width: CGFloat, division: CGRect?) {
    self.width = width
    let minimum: CGFloat = 380
    let x = division?.midX ?? width / 2
    let vertical = division.map { $0.height > $0.width } ?? true
    split = vertical && min(x, width - x) >= minimum ? x : nil
  }

  struct Pane {
    let x: CGFloat
    let width: CGFloat
    let visible: Bool
  }

  func pane(detail: Bool, opened: Bool) -> Pane {
    if detail {
      let x = split ?? 0
      return Pane(x: opened ? x : width, width: width - x, visible: opened)
    }
    let hidden = opened && split == nil
    return Pane(x: hidden ? -width : 0, width: opened ? split ?? width : width, visible: !hidden)
  }
}
