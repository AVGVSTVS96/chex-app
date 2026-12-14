import ExpoModulesCore
import ExpoUI

public final class PagesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Pages")
    OnCreate {
      ViewModifierRegistry.register("questionTarget") { params, appContext, _ in
        try QuestionTarget(from: params, appContext: appContext)
      }
    }
    OnDestroy {
      ViewModifierRegistry.unregister("questionTarget")
    }
    ExpoUIView(PagesView.self)
    ExpoUIView(ConversationView.self)
  }
}
