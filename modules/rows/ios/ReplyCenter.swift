import Foundation

// Center on the visible part of the row. When only a sliver remains, keep the
// whole circle clear of the header and composer, even at the peak of its pop.
func replyCenter(in row: CGRect, viewport: ClosedRange<CGFloat>?, radius: CGFloat) -> CGFloat? {
  guard let viewport else { return row.midY }
  let top = max(row.minY, viewport.lowerBound)
  let bottom = min(row.maxY, viewport.upperBound)
  guard top < bottom else { return nil }
  let inset = min(radius, (viewport.upperBound - viewport.lowerBound) / 2)
  return min(viewport.upperBound - inset, max(viewport.lowerBound + inset, (top + bottom) / 2))
}
