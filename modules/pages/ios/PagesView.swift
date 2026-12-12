import ExpoModulesCore
import ExpoUI
import SwiftUI

struct Bleed: Record {
  @Field var leading: CGFloat = 0
  @Field var trailing: CGFloat = 0
}

extension EnvironmentValues {
  @Entry var pageBleed = Bleed()
}

final class PagesProps: UIBaseViewProps {
  @Field var detailPresented = false
  @Field var bleed = Bleed()
  var onCapacityChange = EventDispatcher()
}

// Both children stay mounted across resizes. Only the outside edges can draw
// beyond a page. Report capacity for focus and selection, never for sizing.
struct PagesView: ExpoSwiftUI.View {
  @ObservedObject var props: PagesProps

  var body: some View {
    GeometryReader { room in
      let layout = PageLayout(width: room.size.width, division: division(in: room))
      let children = props.children ?? []
      ZStack(alignment: .topLeading) {
        ForEach(Array(children.enumerated()), id: \.element.childIdentity) { index, child in
          let pane = layout.pane(detail: index == 1, opened: props.detailPresented)
          let bleed = edges(of: pane, in: layout.width)
          let view: any View = child.childView
          AnyView(view)
            .environment(\.pageBleed, bleed)
            .frame(width: pane.width, alignment: .top)
            .clipShape(Span(from: -bleed.leading, to: pane.width + bleed.trailing))
            .compositingGroup()
            .opacity(pane.visible ? 1 : 0)
            .allowsHitTesting(pane.visible)
            .accessibilityHidden(!pane.visible)
            .offset(x: pane.x)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .onChange(of: layout.split != nil, initial: true) { _, paired in
        props.onCapacityChange(["paired": paired])
      }
    }
  }

  private func division(in room: GeometryProxy) -> CGRect? {
    guard #available(iOS 27.1, *) else { return nil }
    return room.reservedRegions(kind: .division, options: .includeInactive).first?.frame
  }

  private func edges(of pane: PageLayout.Pane, in width: CGFloat) -> Bleed {
    var edges = Bleed()
    if pane.x == 0 { edges.leading = props.bleed.leading }
    if pane.x + pane.width >= width - 0.5 { edges.trailing = props.bleed.trailing }
    return edges
  }
}

private struct Span: SwiftUI.Shape {
  var from: CGFloat
  var to: CGFloat

  var animatableData: AnimatablePair<CGFloat, CGFloat> {
    get { AnimatablePair(from, to) }
    set { (from, to) = (newValue.first, newValue.second) }
  }

  func path(in rect: CGRect) -> Path {
    Path(CGRect(x: from, y: rect.minY, width: max(0, to - from), height: rect.height))
  }
}
