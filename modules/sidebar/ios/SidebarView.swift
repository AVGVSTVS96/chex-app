import ExpoModulesCore
import UIKit

// Its second child, the app, slid aside over its first, the sidebar. It moves its own two holders,
// never a React view, and the app is off its place only under the scrim, which takes every touch,
// and hidden from accessibility, so nothing reaches it where it no longer is. The app slides as
// layers under a holder that stays put: iOS lays out a view that has moved against the window,
// and would draw the tab bar's pill in the Duo's side column over the slice of the app left in view.
final class SidebarView: ExpoView, UIGestureRecognizerDelegate {
  let onOpenChange = EventDispatcher()
  var open = false { didSet { if open != resting { settle(open, velocity: 0, reveal: open && !moving) } } }
  var enabled = false
  var reach: CGFloat = 0 { didSet { setNeedsLayout() } }  // the sidebar's width, how far the app slides
  var corner: CGFloat = 0 { didSet { setNeedsLayout() } }
  var feel = SidebarFeel() { didSet { setNeedsLayout() } }
  let scrim = UIView()

  private let under = UIView(), over = Slid(), surface = UIView(), content = UIView()
  // Behind `surface`, which clips to its corners, and the same shape, so its shadow follows them.
  private let shade = UIView()
  private let pan = UIPanGestureRecognizer()
  private var p: CGFloat = 0  // 0 closed, 1 open, a little over while pulled past open
  private var resting = false  // where it is headed
  private var moving = false  // dragged or in flight
  private var grabbed: CGFloat = 0  // p when the drag began
  private var moves = 0  // only the latest spring's end comes to rest

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    shade.isUserInteractionEnabled = false
    shade.backgroundColor = .black
    shade.layer.shadowOffset = .zero
    for shaped in [shade, surface] { shaped.layer.cornerCurve = .continuous }
    scrim.isAccessibilityElement = true
    scrim.accessibilityTraits = .button
    scrim.accessibilityIdentifier = "sidebar-scrim"
    scrim.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(dismiss)))
    surface.addSubview(content)
    surface.addSubview(scrim)
    over.addSubview(shade)
    over.addSubview(surface)
    addSubview(under)
    addSubview(over)
    pan.addTarget(self, action: #selector(panned))
    pan.delegate = self
    addGestureRecognizer(pan)
    show(false)
  }

  // The holders may be transformed, so they take bounds and a center, never a frame.
  override func layoutSubviews() {
    super.layoutSubviews()
    let room = CGRect(origin: .zero, size: bounds.size)
    for holder in [under, over] {
      holder.bounds = room
      holder.center = CGPoint(x: bounds.midX, y: bounds.midY)
    }
    surface.frame = room
    content.frame = room
    scrim.frame = room
    shade.frame = room
    shade.layer.shadowRadius = feel.shadow.width / 2
    shade.layer.shadowOpacity = Float(feel.shadow.opacity)
    draw(p)
  }

  // Fabric would add both children to this view; each goes into its holder instead, and comes out
  // of wherever it is, so the base class's checks on its own subviews never run.
  override func mountChildComponentView(_ child: UIView, index: Int) {
    (index == 0 ? under : content).addSubview(child)
  }

  override func unmountChildComponentView(_ child: UIView, index: Int) {
    child.removeFromSuperview()
  }

  override func accessibilityPerformEscape() -> Bool {
    guard resting else { return false }
    dismiss()
    return true
  }

  // A drag eases the rows into place early, then only the foreground moves. A tap
  // sets just the endpoints, so UIKit carries both layers on the same spring.
  private func draw(_ p: CGFloat) {
    let shown = min(1, max(0, p))
    let t = min(1, shown / feel.parallaxEnd)
    let remaining = (1 - t) * (1 - t) * (1 + 2 * t)
    let offset = UIAccessibility.isReduceMotionEnabled ? 0 : -reach * feel.parallax * remaining
    over.layer.sublayerTransform = CATransform3DMakeTranslation(p * reach, 0, 0)
    under.transform = CGAffineTransform(translationX: offset, y: 0)
    scrim.alpha = shown
    shade.alpha = shown
    for shaped in [shade, surface] { shaped.layer.cornerRadius = corner * shown }
  }

  // Whether anything but the app in its place is on screen: all of it is off while resting closed.
  private func show(_ on: Bool) {
    under.isHidden = !on
    scrim.isHidden = !on
    scrim.isUserInteractionEnabled = on
    surface.layer.masksToBounds = on
    content.accessibilityElementsHidden = on
  }

  private func start() {
    moving = true
    moves += 1
    show(true)
    // iOS places the tab bar again as the keyboard leaves, so that happens before the app slides.
    window?.endEditing(true)
    window?.layoutIfNeeded()
  }

  private func settle(_ open: Bool, velocity: CGFloat, reveal: Bool) {
    start()
    resting = open
    p = open ? 1 : 0
    if reveal && !UIAccessibility.isReduceMotionEnabled { sweep() }
    let spring = open ? feel.open : feel.close
    let move = moves
    UIView.animate(
      springDuration: spring.duration / 1000, bounce: spring.bounce,
      initialSpringVelocity: velocity, delay: 0,
      options: [.allowUserInteraction, .beginFromCurrentState]
    ) {
      self.draw(self.p)
    } completion: { _ in
      if move == self.moves { self.rest() }
    }
  }

  private func rest() {
    moving = false
    show(resting)
    UIAccessibility.post(notification: .screenChanged, argument: nil)
  }

  // Where a gesture, the scrim or VoiceOver's escape sends it, told to JS when `open` says otherwise.
  private func land(_ open: Bool, velocity: CGFloat) {
    settle(open, velocity: velocity, reveal: false)
    if open != self.open { onOpenChange(["open": open]) }
  }

  @objc private func dismiss() {
    land(false, velocity: 0)
  }

  // The sidebar's rows fading in from the top, as a mask swept down over them.
  private func sweep() {
    let tall = bounds.height * (1 + feel.reveal.soft)
    guard tall > 0 else { return }
    let mask = CAGradientLayer()
    mask.frame = CGRect(x: 0, y: 0, width: bounds.width, height: tall)
    mask.colors = [UIColor.black.cgColor, UIColor.black.cgColor, UIColor.clear.cgColor]
    mask.locations = [0, NSNumber(value: 1 / (1 + feel.reveal.soft)), 1]
    under.layer.mask = mask
    let down = CABasicAnimation(keyPath: "position.y")
    down.fromValue = -tall / 2
    down.duration = feel.reveal.duration / 1000
    CATransaction.begin()
    CATransaction.setCompletionBlock { [weak self, weak mask] in
      if let self, let mask, self.under.layer.mask === mask { self.under.layer.mask = nil }
    }
    mask.add(down, forKey: nil)
    CATransaction.commit()
  }

  @objc private func panned(_ pan: UIPanGestureRecognizer) {
    guard reach > 0 else { return }
    switch pan.state {
    case .began:
      // Caught where it's drawn, so a drag carries on from the middle of a spring.
      let drawn = (over.layer.presentation() ?? over.layer).sublayerTransform.m41
      let sidebarX = under.layer.presentation()?.affineTransform().tx
      for view in [under, over, surface, scrim, shade] { view.layer.removeAllAnimations() }
      under.layer.mask = nil
      start()
      p = drawn / reach
      grabbed = p
      draw(p)
      // An interrupted spring can be off the drag curve. Blend out only that difference.
      if let sidebarX, !UIAccessibility.isReduceMotionEnabled {
        let delta = sidebarX - under.transform.tx
        if abs(delta) > 0.5 {
          let correction = CABasicAnimation(keyPath: "transform.translation.x")
          correction.isAdditive = true
          correction.fromValue = delta
          correction.toValue = 0
          correction.duration = 0.12
          correction.timingFunction = CAMediaTimingFunction(name: .easeOut)
          under.layer.add(correction, forKey: "catch")
        }
      }
    case .changed:
      let dragged = grabbed + pan.translation(in: self).x / reach
      p = dragged > 1 ? 1 + (dragged - 1) * feel.resist : max(0, dragged)
      draw(p)
    case .ended, .cancelled:
      let speed = pan.velocity(in: self).x
      let open =
        pan.state == .cancelled
        ? resting
        : abs(speed) > feel.letGo.speed
          ? speed > 0 : p > (resting ? feel.letGo.close : feel.letGo.open)
      // The spring starts at the finger's speed, as a share of the way left.
      let left = ((open ? 1 : 0) - p) * reach
      land(open, velocity: left == 0 ? 0 : speed / left)
    default:
      break
    }
  }

  // MARK: - UIGestureRecognizerDelegate

  // Resting closed, only a touch at the leading edge, and only where the app wants the swipe.
  func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
    guard reach > 0 else { return false }
    return resting || moving || (enabled && touch.location(in: self).x <= feel.edge)
  }

  // Mostly sideways, and toward open when it's closed: a vertical drag fails at once.
  override func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
    guard recognizer === pan else { return super.gestureRecognizerShouldBegin(recognizer) }
    let speed = pan.velocity(in: self)
    return abs(speed.x) > abs(speed.y) && (resting || moving || speed.x > 0)
  }

  // Every other pan waits for this one, which only ever sees the touches above, so a scroll view
  // or a swiped message under the edge never races it.
  func gestureRecognizer(
    _ recognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer
  ) -> Bool {
    other is UIPanGestureRecognizer
  }
}

// Holds what slides. It stays where it is, so a touch on nothing it holds goes on to the sidebar.
private final class Slid: UIView {
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    return hit === self ? nil : hit
  }
}
