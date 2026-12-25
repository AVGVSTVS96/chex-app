import ExpoModulesCore
import ExpoUI
import Pages
import SwiftUI

struct SwipeSide: Record {
  @Field var label: String = ""
  @Field var symbol: String = ""
  @Field var tint: Color = .gray
}

struct SwipeSpring: Record {
  // Milliseconds.
  @Field var duration: Double = 350
  @Field var bounce: Double = 0.2
}

struct SwipeFeel: Record {
  // How far a drag goes before letting go fires its side, and the share of the drag the content follows past it.
  @Field var threshold: CGFloat = 64
  @Field var resistance: CGFloat = 0.25
  // A card's share of the drag's vertical part, the most it drifts, its tilt at the threshold in
  // degrees, and its content's blur there.
  @Field var driftY: CGFloat = 0.25
  @Field var maxDriftY: CGFloat = 28
  @Field var tiltDeg: Double = 2.5
  @Field var blur: CGFloat = 12
  @Field var spring: SwipeSpring = SwipeSpring()
}

final class SwipeProps: UIBaseViewProps {
  // Dragged toward the trailing edge, and toward the leading one. A side that isn't given doesn't move.
  @Field var leading: SwipeSide?
  @Field var trailing: SwipeSide?
  @Field var feel: SwipeFeel = SwipeFeel()
  // Given, the content is a card with these corners: it drifts and tilts with the drag, and blurs
  // under the side's tint and badge, inside a crisp outline.
  @Field var cardRadius: CGFloat?
  // How far inside its own edges a plain message's content starts, which its side's circle keeps to.
  @Field var gutter: CGFloat = 0
  var onLeading = EventDispatcher()
  var onTrailing = EventDispatcher()
}

// A message that swipes, and letting go past the threshold fires that side. Leading springs back;
// trailing flies off and stays off. A plain message slides clear of the side's symbol in a circle; a
// card carries it with its label as a badge in the corner the swipe leads with.
struct SwipeView: ExpoSwiftUI.View {
  @ObservedObject var props: SwipeProps
  @Environment(\.accessibilityReduceMotion) private var calm
  @State private var drag = CGSize.zero
  @State private var start = CGSize.zero
  @State private var shown = Shown()
  @State private var gone = false
  @State private var fling: CGFloat = 0
  @State private var ticks = 0
  @State private var width: CGFloat = 0

  private var spring: Animation {
    .spring(duration: props.feel.spring.duration / 1000, bounce: props.feel.spring.bounce)
  }

  var body: some View {
    let children = props.children ?? []
    ZStack {
      ForEach(Array(children.enumerated()), id: \.element.childIdentity) { _, child in
        let view: any View = child.childView
        AnyView(view)
      }
    }
    .modifier(
      Pull(
        drag: drag, away: gone ? 1 : 0, shown: shown, leading: props.leading,
        trailing: props.trailing, feel: props.feel, radius: props.cardRadius,
        gutter: props.gutter, calm: calm, width: width, fling: fling))
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
    .sensoryFeedback(.impact(flexibility: .rigid), trigger: ticks)
    .gesture(
      Pan(leading: props.leading != nil, trailing: props.trailing != nil && !gone) {
        // From where the content is drawn, so catching it on its way back carries on from there.
        start = shown.drag
      } changed: { moved in
        let x = min(
          props.leading != nil ? .infinity : 0,
          max(props.trailing != nil && !gone ? -.infinity : 0, start.width + moved.width))
        let threshold = props.feel.threshold
        if (abs(x) >= threshold) != (abs(drag.width) >= threshold) { ticks += 1 }
        withAnimation(.interactiveSpring()) {
          drag = CGSize(width: x, height: start.height + moved.height)
        }
      } ended: { lifted, velocity in
        if lifted { release(velocity) } else { withAnimation(spring) { drag = .zero } }
      }
    )
    .action(props.leading) { props.onLeading() }
    .action(gone ? nil : props.trailing) { dismiss(.zero) }
  }

  private func release(_ velocity: CGPoint) {
    if drag.width <= -props.feel.threshold {
      dismiss(velocity)
    } else {
      if drag.width >= props.feel.threshold { props.onLeading() }
      // The drag's spring is still in flight, so this one takes over its velocity.
      withAnimation(spring) { drag = .zero }
    }
  }

  // Off along the way it was let go: the spring starts at the finger's speed, as a share of the way off.
  private func dismiss(_ velocity: CGPoint) {
    fling = velocity.y * 0.2
    let speed = max(0, -velocity.x) / max(1, width)
    withAnimation(
      .interpolatingSpring(
        duration: props.feel.spring.duration / 1000, bounce: 0, initialVelocity: speed)
    ) {
      gone = true
    }
    props.onTrailing()
  }
}

// Where the content is drawn right now, mid-spring too, which the state behind it doesn't say.
private final class Shown {
  var drag = CGSize.zero
}

// Draws the content for a drag. Animatable, so a spring runs through every frame of it.
private struct Pull: ViewModifier, Animatable {
  var drag: CGSize
  // 0 in place, 1 flown off.
  var away: CGFloat
  let shown: Shown
  let leading: SwipeSide?
  let trailing: SwipeSide?
  let feel: SwipeFeel
  let radius: CGFloat?
  let gutter: CGFloat
  let calm: Bool
  let width: CGFloat
  let fling: CGFloat
  @Environment(\.displayScale) private var scale

  var animatableData: AnimatablePair<CGSize.AnimatableData, CGFloat> {
    get { AnimatablePair(drag.animatableData, away) }
    set {
      drag.animatableData = newValue.first
      away = newValue.second
      shown.drag = drag
    }
  }

  private var threshold: CGFloat { max(1, feel.threshold) }

  // How far past its edge a card at rest may draw, a shadow say.
  private static let spill: CGFloat = 64

  // The drag up to the threshold, and `resistance` of it beyond.
  private var x: CGFloat {
    let past = max(0, abs(drag.width) - threshold)
    return (drag.width < 0 ? -1 : 1) * (min(abs(drag.width), threshold) + past * feel.resistance)
  }

  // `driftY` of the drag near rest, easing to a stop at `maxDriftY`.
  private var y: CGFloat {
    let most = max(1, feel.maxDriftY)
    return most * tanh(drag.height * feel.driftY / most)
  }

  func body(content: Content) -> some View {
    let lively = radius != nil && !calm
    let pull = max(-1, min(1, x / threshold))
    card(content, blur: lively ? feel.blur * abs(pull) : 0, tint: abs(pull))
      .rotationEffect(.degrees(lively ? feel.tiltDeg * pull : 0), anchor: .bottom)
      .offset(x: x - away * width, y: lively ? y + away * fling : 0)
      .opacity(1 - away)
      .background(alignment: drag.width < 0 ? .trailing : .leading) {
        if radius == nil, drag.width != 0, let side = drag.width < 0 ? trailing : leading {
          dot(side)
        }
      }
  }

  // Midway across the gap the message has opened beside its gutter, where it parks once the drag
  // is past the threshold.
  private func dot(_ side: SwipeSide) -> some View {
    let pulled = abs(drag.width)
    let center = gutter + min(pulled, threshold) / 2
    return Dot(
      side: side,
      progress: max(0, min(1, (pulled - Dot.slack) / max(1, threshold - Dot.slack))),
      armed: pulled >= threshold, calm: calm
    )
    .offset(x: (drag.width < 0 ? -1 : 1) * (center - Dot.size / 2))
  }

  // The blur is opaque, so the card's surface stays solid to its edge, and the outline is drawn over
  // it, so it stays crisp. At rest nothing clips the card, so what it draws past its edge shows.
  @ViewBuilder
  private func card(_ content: Content, blur: CGFloat, tint: CGFloat) -> some View {
    if let radius {
      let side = drag.width < 0 ? trailing : leading
      let outline = RoundedRectangle(cornerRadius: radius, style: .continuous)
      content
        .blur(radius: blur, opaque: true)
        .overlay { side?.tint.opacity(0.14 * tint).allowsHitTesting(false) }
        .mask {
          if drag.width == 0 && away == 0 {
            Rectangle().padding(-Self.spill)
          } else {
            outline
          }
        }
        .overlay {
          outline
            .strokeBorder(Color(.separator).opacity(min(1, tint * 2)), lineWidth: 1 / scale)
            .allowsHitTesting(false)
        }
        .overlay(alignment: drag.width < 0 ? .topTrailing : .topLeading) {
          if let side {
            Badge(side: side, solid: abs(drag.width) >= threshold)
              .opacity(min(1, tint * 2))
              .padding(16)
          }
        }
    } else {
      content
    }
  }
}

// The side's symbol in a ring, which fills once letting go would fire it, over its label.
private struct Badge: View {
  let side: SwipeSide
  let solid: Bool

  var body: some View {
    VStack(spacing: 6) {
      Image(systemName: side.symbol)
        .font(.system(size: 18, weight: .medium))
        .foregroundStyle(solid ? Color(.systemBackground) : side.tint)
        .frame(width: 44, height: 44)
        .background(side.tint.opacity(solid ? 1 : 0), in: Circle())
        .overlay(Circle().strokeBorder(side.tint, lineWidth: 1.5))
      Text(side.label)
        .font(.caption.weight(.medium))
        .foregroundStyle(side.tint)
    }
    .animation(.snappy(duration: 0.18), value: solid)
    .accessibilityHidden(true)
  }
}

// A plain message's side: its symbol in a circle that grows out of the gap as the drag nears the
// threshold, and takes the side's tint with a pop once letting go would fire it.
private struct Dot: View {
  @Environment(\.messageViewport) private var viewport
  let side: SwipeSide
  // 0 at rest, 1 at the threshold.
  let progress: CGFloat
  let armed: Bool
  let calm: Bool

  static let size: CGFloat = 36
  // The drag it sits out before it shows.
  static let slack: CGFloat = 8
  // Its scale as it appears, at the threshold, and at the top of its pop.
  private static let small: CGFloat = 0.25
  private static let ready: CGFloat = 0.92
  private static let pop: CGFloat = 1.18

  var body: some View {
    GeometryReader { row in
      let frame = row.frame(in: .scrollView(axis: .vertical))
      if let y = replyCenter(in: frame, viewport: viewport, radius: Self.size * Self.pop / 2) {
        circle.position(x: Self.size / 2, y: y - frame.minY)
      }
    }
    .frame(width: Self.size)
    .allowsHitTesting(false)
  }

  private var circle: some View {
    let rest = armed ? 1 / Self.ready : 1
    let peak = armed && !calm ? Self.pop / Self.ready : rest
    return Image(systemName: side.symbol)
      .font(.system(size: 15, weight: .medium))
      .foregroundStyle(armed ? Color(.systemBackground) : Color.primary.opacity(0.75))
      .frame(width: Self.size, height: Self.size)
      .background(armed ? side.tint : Color(.tertiarySystemFill), in: Circle())
      .animation(.snappy(duration: 0.18), value: armed)
      .keyframeAnimator(initialValue: CGFloat(1), trigger: armed) { circle, lift in
        circle.scaleEffect(lift * (Self.small + (Self.ready - Self.small) * progress))
      } keyframes: { _ in
        KeyframeTrack {
          SpringKeyframe(peak, duration: 0.14, spring: .snappy)
          SpringKeyframe(rest, duration: 0.3, spring: .bouncy)
        }
      }
      .opacity(progress)
      .accessibilityHidden(true)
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
// scrolls as ever and a sideways one never moves the list. A code block or table under the finger
// scrolls first, until it has no more to show that way.
private struct Pan: UIGestureRecognizerRepresentable {
  let leading: Bool
  let trailing: Bool
  let began: () -> Void
  let changed: (CGSize) -> Void
  // True when the finger was lifted, false when iOS took the touch away, and how fast it was moving.
  let ended: (Bool, CGPoint) -> Void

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
    case .began: began()
    case .changed:
      let moved = pan.translation(in: pan.view)
      changed(CGSize(width: moved.x, height: moved.y))
    case .ended: ended(true, pan.velocity(in: pan.view))
    case .cancelled, .failed: ended(false, .zero)
    default: break
    }
  }

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var leading = false
    var trailing = false
    private weak var touched: UIView?

    func gestureRecognizer(_: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
      touched = touch.view
      return true
    }

    func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
      guard let pan = recognizer as? UIPanGestureRecognizer else { return false }
      let velocity = pan.velocity(in: pan.view)
      guard abs(velocity.x) > abs(velocity.y) else { return false }
      return (velocity.x > 0 ? leading : trailing) && !scrolls(toStart: velocity.x > 0)
    }

    private func scrolls(toStart: Bool) -> Bool {
      var view = touched
      while let inside = view, !(inside is UIScrollView) { view = inside.superview }
      guard let scroll = view as? UIScrollView else { return false }
      let x = scroll.contentOffset.x
      return toStart ? x > 0 : x < scroll.contentSize.width - scroll.bounds.width
    }

    func gestureRecognizer(
      _: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer
    ) -> Bool {
      other.view is UIScrollView
    }
  }
}
