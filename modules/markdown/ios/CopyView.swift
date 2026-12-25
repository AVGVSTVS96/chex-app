import ExpoModulesCore
import ExpoUI
import SwiftUI

final class CopyProps: UIBaseViewProps {
  @Field var text: String = ""
  @Field var label: String = "Copy"
  @Field var color: Color = .secondary
}

struct CopyView: ExpoSwiftUI.View {
  @ObservedObject var props: CopyProps

  var body: some View {
    CopyButton(label: props.label, color: props.color) { UIPasteboard.general.string = props.text }
  }
}

// Turns to a check for a moment once it has copied.
struct CopyButton: View {
  let label: String
  let color: Color
  let copy: () -> Void
  @State private var copies = 0
  @State private var copied = false

  var body: some View {
    Button {
      copy()
      copies += 1
    } label: {
      Image(systemName: copied ? "checkmark" : "square.on.square")
        .font(.footnote)
        .foregroundStyle(color)
        .contentTransition(.symbolEffect(.replace))
        .frame(minWidth: 44, minHeight: 32)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(copied ? "Copied" : label)
    .sensoryFeedback(.success, trigger: copies)
    .task(id: copies) {
      guard copies > 0 else { return }
      withAnimation { copied = true }
      guard (try? await Task.sleep(for: .seconds(1.5))) != nil else { return }
      withAnimation { copied = false }
    }
  }
}
