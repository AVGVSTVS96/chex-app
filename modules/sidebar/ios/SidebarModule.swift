import ExpoModulesCore
import UIKit

struct SidebarSpring: Record {
  // Milliseconds.
  @Field var duration: Double = 380
  @Field var bounce: Double = 0
}

struct SidebarLetGo: Record {
  // Let go slower than `speed` (points a second), it opens past `open` from closed and stays open
  // past `close` from open, each a share of the width.
  @Field var open: CGFloat = 0.4
  @Field var close: CGFloat = 0.6
  @Field var speed: CGFloat = 450
}

struct SidebarReveal: Record {
  // Milliseconds, and the fading band's height as a share of the sidebar's.
  @Field var duration: Double = 260
  @Field var soft: CGFloat = 0.35
}

struct SidebarShadow: Record {
  // How far it spreads past the foreground's edge, and how dark it is against it.
  @Field var width: CGFloat = 16
  @Field var opacity: CGFloat = 0.18
}

struct SidebarFeel: Record {
  @Field var edge: CGFloat = 32
  @Field var parallax: CGFloat = 0.23  // travel as a fraction of the sidebar width
  @Field var parallaxEnd: CGFloat = 0.62  // fraction of the drag at which the sidebar comes to rest
  @Field var resist: CGFloat = 0.15
  @Field var open: SidebarSpring = SidebarSpring()
  @Field var close: SidebarSpring = {
    var spring = SidebarSpring()
    spring.duration = 340
    return spring
  }()
  @Field var letGo: SidebarLetGo = SidebarLetGo()
  @Field var reveal: SidebarReveal = SidebarReveal()
  @Field var shadow: SidebarShadow = SidebarShadow()
}

public final class SidebarModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Sidebar")
    View(SidebarView.self) {
      Events("onOpenChange")
      Prop("open") { (view, open: Bool) in view.open = open }
      Prop("enabled") { (view, enabled: Bool) in view.enabled = enabled }
      Prop("reach") { (view, reach: CGFloat) in view.reach = reach }
      Prop("corner") { (view, corner: CGFloat) in view.corner = corner }
      Prop("scrim") { (view, color: UIColor) in view.scrim.backgroundColor = color }
      Prop("closeLabel") { (view, label: String) in view.scrim.accessibilityLabel = label }
      Prop("feel") { (view, feel: SidebarFeel) in view.feel = feel }
    }
  }
}
