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
  // Each change goes to the latest message.
  @Field var latest: Int = 0
  @Field var headColors: [Color] = []
  @Field var footColors: [Color] = []
}

private struct HistoryPosition: Equatable {
  let prepended: String?
  let scroll: ScrollGeometry
}

private enum Question: PreferenceKey {
  typealias Value = (visit: Int, bounds: Anchor<CGRect>)?
  static let defaultValue: Value = nil
  static func reduce(value: inout Value, nextValue: () -> Value) {
    value = value ?? nextValue()
  }
}

struct QuestionTarget: ViewModifier, Record {
  @Field var visit: Int = 0

  func body(content: Content) -> some View {
    content.anchorPreference(key: Question.self, value: .bounds) { (visit, $0) }
  }
}

private struct QuestionPosition: Equatable {
  let visit: Int
  let y: CGFloat
  let height: CGFloat
}

// The inset reserves the whole dock, including any work line, quote, attachments and multiline
// field. Its measured height only affects drawing, never layout.
struct ConversationView: ExpoSwiftUI.View {
  @ObservedObject var props: ConversationProps
  @Environment(\.pageBleed) private var bleed
  // How far from the end still counts as reading the latest message.
  private static let near: CGFloat = 100
  @State private var reserved: CGFloat = 0
  @State private var position = ScrollPosition(edge: .bottom)
  @State private var readingAnchor: (distanceFromEnd: CGFloat, height: CGFloat)?

  @State private var questionY: CGFloat?
  @State private var away = false
  @State private var scrolling = false

  var body: some View {
    if let children = props.children, children.count == 3 {
      let messages: any View = children[0].childView
      let dock: any View = children[1].childView
      let toLatest: any View = children[2].childView
      let prepended = props.prepended
      GeometryReader { room in
        let foot = min(reserved, room.size.height)
        let bottom = room.size.height - foot
        let head = min(props.head, bottom)
        ScrollView(.vertical, showsIndicators: false) {
          AnyView(messages)
            .environment(\.messageViewport, head...bottom)
            .onGeometryChange(for: Bool.self) {
              $0.frame(in: .scrollView(axis: .vertical)).maxY - bottom > Self.near
            } action: { left in
              // The keyboard rising while a chat opens can leave it short of the end before anyone scrolls.
              if left, !scrolling, !position.isPositionedByUser, questionY == nil {
                position.scrollTo(edge: .bottom)
              } else {
                away = left
              }
            }
            .frame(width: room.size.width)
            .overlayPreferenceValue(Question.self) { question in
              if let question {
                reveal(question, available: bottom - head)
              }
            }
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
        .onChange(of: props.latest) {
          readingAnchor = nil
          questionY = nil
          withAnimation { position.scrollTo(edge: .bottom) }
        }
        .onScrollPhaseChange { _, phase in
          scrolling = phase.isScrolling
          if phase == .tracking || phase == .interacting {
            readingAnchor = nil
            questionY = nil
          }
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
        .overlay(alignment: .bottomTrailing) {
          ZStack {
            if away {
              AnyView(toLatest).transition(.scale(scale: 0.8).combined(with: .opacity))
            }
          }
          .animation(.snappy, value: away)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
          AnyView(dock)
            .padding(.top, props.clearance)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { reserved = $0 }
        }
      }
    }
  }

  // Resolve the top of the card against the stack, below the header. Late text layout
  // changes the stack's height even when the card itself stays at the top.
  private func reveal(
    _ question: (visit: Int, bounds: Anchor<CGRect>), available: CGFloat
  ) -> some View {
    GeometryReader { stack in
      let height = stack.size.height
      let y = max(0, min(stack[question.bounds].minY, height - available))
      let target = QuestionPosition(visit: question.visit, y: y, height: height)
      Color.clear
        .onChange(of: target, initial: true) { old, new in
          let opening = old == new || old.visit != new.visit
          guard opening || questionY != nil else { return }
          questionY = new.y
          if new.y == 0 {
            position.scrollTo(edge: .top)
          } else {
            position.scrollTo(y: new.y)
          }
        }
        .onDisappear { questionY = nil }
    }
    .allowsHitTesting(false)
  }

  // A page takes several layout passes as its text and attachments acquire their heights.
  private func preservePosition(_ old: HistoryPosition, _ new: HistoryPosition) {
    let prior = old.scroll
    let next = new.scroll
    if let questionY, new.prepended == nil {
      if abs(next.contentOffset.y - questionY) > 0.5 {
        position.scrollTo(y: questionY)
      }
      return
    }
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
