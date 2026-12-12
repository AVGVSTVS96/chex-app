import ExpoModulesCore
import ExpoUI
import SwiftUI

final class ConversationProps: UIBaseViewProps {
  @Field var head: CGFloat = 0
  @Field var clearance: CGFloat = 0
  @Field var headColors: [Color] = []
  @Field var footColors: [Color] = []
}

// The inset reserves the whole dock, including any work line, quote, attachments and multiline
// field. Its measured height only paints the fade. It never feeds back into layout.
struct ConversationView: ExpoSwiftUI.View {
  @ObservedObject var props: ConversationProps
  @Environment(\.pageBleed) private var bleed
  @State private var reserved: CGFloat = 0

  var body: some View {
    if let children = props.children, children.count == 2 {
      let messages: any View = children[0].childView
      let dock: any View = children[1].childView
      GeometryReader { room in
        let foot = min(reserved, room.size.height)
        ScrollView(.vertical, showsIndicators: false) {
          AnyView(messages).padding(.top, props.head)
        }
        .scrollClipDisabled()
        .scrollDismissesKeyboard(.immediately)
        .defaultScrollAnchor(.bottom)
        .accessibilityIdentifier("thread-messages")
        // The mask spans the whole viewport. Measuring inside the inset fades the final row twice.
        .mask(alignment: .top) {
          VStack(spacing: 0) {
            LinearGradient(colors: props.headColors, startPoint: .top, endPoint: .bottom)
              .frame(height: min(props.head, room.size.height - foot))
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
}
