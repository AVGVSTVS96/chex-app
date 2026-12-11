import ExpoModulesCore
import ExpoUI
import SwiftUI

struct SwipeSide: Record {
  @Field var label: String = ""
  @Field var symbol: String = ""
  @Field var tint: Color = .gray
}

struct SwipeSpring: Record {
  // Milliseconds.
  @Field var duration: Double = 0
  @Field var bounce: Double = 0
}

struct SwipeFeel: Record {
  // How far a drag goes before letting go fires its side, and the share of the drag the content follows past it.
  @Field var threshold: CGFloat = 0
  @Field var resistance: CGFloat = 0
  @Field var spring: SwipeSpring = SwipeSpring()
}

final class SwipeProps: UIBaseViewProps {
  // Dragged toward the trailing edge, and toward the leading one. A side that isn't given doesn't move.
  @Field var leading: SwipeSide?
  @Field var trailing: SwipeSide?
  @Field var feel: SwipeFeel = SwipeFeel()
  var onLeading = EventDispatcher()
  var onTrailing = EventDispatcher()
}

// A message that swipes: its content follows a sideways drag over the side's symbol and label, and
// letting go past the threshold fires that side. Leading springs back; trailing slides off and stays off.
struct SwipeView: ExpoSwiftUI.View {
  @ObservedObject var props: SwipeProps
  @State private var drag: CGFloat = 0
  @State private var gone = false
  @State private var width: CGFloat = 0

  private var spring: Animation {
    .spring(duration: props.feel.spring.duration / 1000, bounce: props.feel.spring.bounce)
  }

  // The drag up to the threshold, and `resistance` of it beyond.
  private var pulled: CGFloat {
    let threshold = props.feel.threshold
    let past = max(0, abs(drag) - threshold)
    return (drag < 0 ? -1 : 1) * (min(abs(drag), threshold) + past * props.feel.resistance)
  }

  var body: some View {
    let children = props.children ?? []
    ZStack {
      if gone || drag < 0, let side = props.trailing {
        under(side, at: .trailing)
      } else if drag > 0, let side = props.leading {
        under(side, at: .leading)
      }
      ForEach(Array(children.enumerated()), id: \.element.childIdentity) { _, child in
        let view: any View = child.childView
        AnyView(view)
      }
      .offset(x: gone ? -width : pulled)
      .opacity(gone ? 0 : 1)
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
    .gesture(
      Pan(leading: props.leading != nil, trailing: props.trailing != nil && !gone) { x in
        drag = x
      } ended: { fires in
        if fires { release() } else { withAnimation(spring) { drag = 0 } }
      }
    )
    .action(props.leading) { props.onLeading() }
    .action(gone ? nil : props.trailing, dismiss)
  }

  private func under(_ side: SwipeSide, at edge: Alignment) -> some View {
    let shown = gone ? 1 : min(1, abs(pulled) / max(1, props.feel.threshold))
    return Label(side.label, systemImage: side.symbol)
      .font(.footnote)
      .foregroundStyle(side.tint)
      .opacity(shown)
      .frame(maxWidth: .infinity, alignment: edge)
      .accessibilityHidden(true)
  }

  private func release() {
    if drag <= -props.feel.threshold {
      dismiss()
    } else {
      if drag >= props.feel.threshold { props.onLeading() }
      withAnimation(spring) { drag = 0 }
    }
  }

  private func dismiss() {
    withAnimation(spring) {
      gone = true
      drag = 0
    }
    props.onTrailing()
  }
}

extension View {
  @ViewBuilder
  fileprivate func action(_ side: SwipeSide?, _ fire: @escaping () -> Void) -> some View {
    if let side {
      accessibilityAction(named: Text(side.label), fire)
    } else {
      self
    }
  }
}

// A pan that begins only when the finger first moves mostly sideways, toward a side that's given.
// Scroll views wait for it to fail, which it does on the first vertical movement, so a vertical drag
// scrolls as ever and a sideways one never moves the list.
private struct Pan: UIGestureRecognizerRepresentable {
  let leading: Bool
  let trailing: Bool
  let changed: (CGFloat) -> Void
  // True when the finger was lifted, false when iOS took the touch away.
  let ended: (Bool) -> Void

  func makeCoordinator(converter _: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_: UIPanGestureRecognizer, context: Context) {
    context.coordinator.leading = leading
    context.coordinator.trailing = trailing
  }

  func handleUIGestureRecognizerAction(_ pan: UIPanGestureRecognizer, context: Context) {
    switch pan.state {
    case .changed:
      let x = pan.translation(in: pan.view).x
      changed(min(leading ? .infinity : 0, max(trailing ? -.infinity : 0, x)))
    case .ended: ended(true)
    case .cancelled, .failed: ended(false)
    default: break
    }
  }

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var leading = false
    var trailing = false

    func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
      guard let pan = recognizer as? UIPanGestureRecognizer else { return false }
      let velocity = pan.velocity(in: pan.view)
      guard abs(velocity.x) > abs(velocity.y) else { return false }
      return velocity.x > 0 ? leading : trailing
    }

    func gestureRecognizer(
      _: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer
    ) -> Bool {
      other.view is UIScrollView
    }
  }
}
