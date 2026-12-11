import ExpoModulesCore
import ExpoUI

public final class RowsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Rows")
    ExpoUIView(SignView.self)
    ExpoUIView(WorkersView.self)
    ExpoUIView(PressView.self)
    ExpoUIView(SwipeView.self)
  }
}
