import ExpoModulesCore
import ExpoUI
import SwiftUI

struct Breath: Record {
  // One breath out and back in, in milliseconds, down to `opacity`, each dot `stagger` after the last.
  @Field var duration: Double = 1800
  @Field var opacity: Double = 0.4
  @Field var stagger: Double = 600
}

private func breathing(_ breath: Breath, after: Double = 0) -> Animation {
  .easeInOut(duration: breath.duration / 2000).repeatForever(autoreverses: true)
    .delay(after * breath.stagger / 1000)
}

final class SignProps: UIBaseViewProps {
  @Field var size: CGFloat = 22
  // A disc with this glyph: question, bang or check. Without one it is a ring.
  @Field var glyph: String?
  // The disc, or the ring's arc and core.
  @Field var color: Color = .gray
  @Field var ink: Color = .black
  @Field var track: Color = .clear
  // How much of the ring is drawn, from 12 o'clock.
  @Field var share: Double = 0
  @Field var core: Bool = false
  @Field var breath: Breath = Breath()
}

// A task's sign, one drawing on a 30 grid at any size: a disc (r 14) with a glyph says what the task
// wants, a ring (r 12.5 on a hair track) shows the share of its steps that are done, and a working
// ring's core breathes. The stroke is 2.7 of the grid throughout.
struct SignView: ExpoSwiftUI.View {
  @ObservedObject var props: SignProps
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var out = false

  private let stroke = StrokeStyle(lineWidth: 2.7, lineCap: .round, lineJoin: .round)

  var body: some View {
    ZStack {
      if let glyph = props.glyph {
        Circle().fill(props.color).frame(width: 28, height: 28)
        Glyph(name: glyph).stroke(props.ink, style: stroke)
        Glyph(name: glyph, dot: true).fill(props.ink)
      } else {
        Circle().stroke(props.track, lineWidth: stroke.lineWidth).frame(width: 25, height: 25)
        Circle().trim(from: 0, to: min(1, max(0, props.share)))
          .stroke(props.color, style: stroke)
          .rotationEffect(.degrees(-90))
          .frame(width: 25, height: 25)
          .animation(.easeInOut(duration: 0.6), value: props.share)
        if props.core {
          Circle().fill(props.color).frame(width: 7.2, height: 7.2)
            .opacity(out ? props.breath.opacity : 1)
            .animation(still ? nil : breathing(props.breath), value: out)
            .onAppear { out = true }
        }
      }
    }
    .frame(width: 30, height: 30)
    .scaleEffect(props.size / 30)
    .frame(width: props.size, height: props.size)
    .accessibilityHidden(true)
  }
}

private struct Glyph: Shape {
  let name: String
  var dot = false

  func path(in _: CGRect) -> Path {
    var path = Path()
    if dot {
      let y: CGFloat? = name == "question" ? 21.6 : name == "bang" ? 21.4 : nil
      if let y { path.addEllipse(in: CGRect(x: 13.65, y: y - 1.35, width: 2.7, height: 2.7)) }
      return path
    }
    switch name {
    case "question":
      path.move(to: CGPoint(x: 11.6, y: 11.9))
      path.addArc(
        center: CGPoint(x: 15.1, y: 11.861), radius: 3.5,
        startAngle: .degrees(179.36), endAngle: .degrees(57.12), clockwise: false)
      path.addCurve(
        to: CGPoint(x: 15, y: 17.6),
        control1: CGPoint(x: 15.7, y: 15.6), control2: CGPoint(x: 15, y: 16.3))
    case "bang":
      path.move(to: CGPoint(x: 15, y: 8.4))
      path.addLine(to: CGPoint(x: 15, y: 17))
    default:
      path.move(to: CGPoint(x: 9.8, y: 15.5))
      path.addLine(to: CGPoint(x: 13.3, y: 19))
      path.addLine(to: CGPoint(x: 20.3, y: 11.4))
    }
    return path
  }
}

final class WorkersProps: UIBaseViewProps {
  @Field var count: Int = 0
  @Field var size: CGFloat = 6
  @Field var spacing: CGFloat = 4
  @Field var color: Color = .blue
  @Field var breath: Breath = Breath()
}

// One dot per worker, breathing in turn. Held still, each is a step fainter than the last.
struct WorkersView: ExpoSwiftUI.View {
  @ObservedObject var props: WorkersProps
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var out = false

  var body: some View {
    HStack(spacing: props.spacing) {
      ForEach(0..<max(0, props.count), id: \.self) { i in
        Circle().fill(props.color).frame(width: props.size, height: props.size)
          .opacity(still ? max(props.breath.opacity, 1 - 0.3 * Double(i)) : out ? props.breath.opacity : 1)
          .animation(still ? nil : breathing(props.breath, after: Double(i)), value: out)
      }
    }
    .onAppear { out = true }
    .accessibilityHidden(true)
  }
}

final class PressProps: UIBaseViewProps {
  // How far its content shrinks while pressed, and how long that takes, in milliseconds.
  @Field var scale: CGFloat = 1
  @Field var duration: Double = 0
  var onPress = EventDispatcher()
}

// A row that is one button: SwiftUI tells a tap from a scroll, and its content shrinks under the finger.
struct PressView: ExpoSwiftUI.View {
  @ObservedObject var props: PressProps

  var body: some View {
    let children = props.children ?? []
    Button {
      props.onPress()
    } label: {
      ForEach(Array(children.enumerated()), id: \.element.childIdentity) { _, child in
        let view: any View = child.childView
        AnyView(view)
      }
    }
    .buttonStyle(Shrinks(scale: props.scale, seconds: props.duration / 1000))
  }
}

private struct Shrinks: ButtonStyle {
  let scale: CGFloat
  let seconds: Double

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed ? scale : 1)
      .animation(.easeOut(duration: seconds), value: configuration.isPressed)
  }
}
