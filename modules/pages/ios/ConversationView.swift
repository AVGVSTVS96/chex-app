import ExpoModulesCore
import ExpoUI
import SwiftUI

extension EnvironmentValues {
  // The unfaded part of the conversation, in the vertical scroll view's coordinates.
  @Entry public var messageViewport: ClosedRange<CGFloat>? = nil
}

final class ConversationProps: UIBaseViewProps {
  @Field var prepended: String?
  @Field var head: CGFloat = 0
  @Field var clearance: CGFloat = 0
  @Field var headColors: [Color] = []
  @Field var footColors: [Color] = []
}

private struct HistoryPosition: Equatable {
  let prepended: String?
  let scroll: ScrollGeometry
}

// The inset reserves the whole dock, including any work line, quote, attachments and multiline
// field. Its measured height only affects drawing, never layout.
struct ConversationView: ExpoSwiftUI.View {
  @ObservedObject var props: ConversationProps
  @Environment(\.pageBleed) private var bleed
  @State private var reserved: CGFloat = 0
  @State private var position = ScrollPosition(edge: .bottom)
  @State private var readingAnchor: (distanceFromEnd: CGFloat, height: CGFloat)?

  var body: some View {
    if let children = props.children, children.count == 2 {
      let messages: any View = children[0].childView
      let dock: any View = children[1].childView
      let prepended = props.prepended
      GeometryReader { room in
        let foot = min(reserved, room.size.height)
        let bottom = room.size.height - foot
        let head = min(props.head, bottom)
        ScrollView(.vertical, showsIndicators: false) {
          AnyView(messages)
            .environment(\.messageViewport, head...bottom)
            .padding(.top, props.head)
        }
        .scrollClipDisabled()
        .scrollDismissesKeyboard(.immediately)
        .defaultScrollAnchor(.bottom)
        .scrollPosition($position)
        .onScrollGeometryChange(for: HistoryPosition.self) {
          HistoryPosition(prepended: prepended, scroll: $0)
        } action: { old, new in
          preservePosition(old, new)
        }
        .onScrollPhaseChange { _, phase in
          if phase == .tracking || phase == .interacting { readingAnchor = nil }
        }
        .accessibilityIdentifier("thread-messages")
        // The mask spans the whole viewport. Measuring inside the inset fades the final row twice.
        .mask(alignment: .top) {
          VStack(spacing: 0) {
            LinearGradient(colors: props.headColors, startPoint: .top, endPoint: .bottom)
              .frame(height: head)
            Rectangle()
            LinearGradient(colors: props.footColors, startPoint: .top, endPoint: .bottom)
              .frame(height: foot)
          }
          .frame(height: room.size.height)
          .padding(.leading, -bleed.leading)
          .padding(.trailing, -bleed.trailing)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
          AnyView(dock)
            .padding(.top, props.clearance)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { reserved = $0 }
        }
      }
    }
  }

  // A page takes several layout passes as its text and attachments acquire their heights.
  private func preservePosition(_ old: HistoryPosition, _ new: HistoryPosition) {
    let prior = old.scroll
    let next = new.scroll
    guard new.prepended != nil, prior.containerSize == next.containerSize,
      prior.contentInsets == next.contentInsets
    else {
      readingAnchor = nil
      return
    }
    if old.prepended != new.prepended {
      let height = prior.contentSize.height
      guard height + prior.contentInsets.bottom > prior.containerSize.height else { return }
      readingAnchor = (height - max(0, prior.contentOffset.y), height)
    }
    // SwiftUI can combine a resize and a scroll. Only correct a change in measured height.
    let height = next.contentSize.height
    guard let anchor = readingAnchor, anchor.height != height else { return }
    readingAnchor = (anchor.distanceFromEnd, height)
    let target = max(0, height - anchor.distanceFromEnd)
    if abs(next.contentOffset.y - target) > 0.5 {
      position.scrollTo(y: target)
    }
  }
}
