import AppIntents
import Foundation

struct AskChex: AppIntent, ProgressReportingIntent {
  static let title: LocalizedStringResource = "Ask Chex"
  static let description = IntentDescription(
    "Sends a request to Chex as a new task. Returns the reply if it arrives soon, or a receipt to follow up in Tasks.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @Parameter(
    title: "Request",
    description: "What to ask or tell Chex, in the person's own words.",
    requestValueDialog: "What should I ask Chex?")
  var request: String

  func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let words = request.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !words.isEmpty else { throw $request.needsValueError() }
    let info = Bundle.main.infoDictionary
    guard let address = info?["ChexURL"] as? String, let url = URL(string: address),
      url.host != nil, let token = info?["ChexToken"] as? String, !token.isEmpty
    else { throw AskError("This build is missing the Chex connection settings.") }

    progress.totalUnitCount = 3
    progress.localizedDescription = "Sending to Chex"
    let answer: String
    do {
      answer = try await SiriTask(url: url, token: token).ask(words) { stage in
        progress.completedUnitCount = stage == .delivered ? 2 : 1
        progress.localizedDescription = stage == .delivered ? "Waiting for a reply" : "Chex received your request"
      }
    } catch {
      try Task.checkCancellation()
      throw AskError("I couldn't confirm delivery to Chex. Check Tasks before asking again.")
    }
    progress.completedUnitCount = 3
    return .result(value: answer, dialog: "\(answer)")
  }
}

#if compiler(>=6.4.2)
  @available(iOS 27.3, *)
  extension AskChex: ToolIntent {}
#endif

struct ChexShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AskChex(), phrases: ["Ask \(.applicationName)", "Tell \(.applicationName)"],
      shortTitle: "Ask Chex", systemImageName: "bubble.left")
  }
}

private struct AskError: Error, CustomLocalizedStringResourceConvertible {
  let localizedStringResource: LocalizedStringResource
  init(_ message: LocalizedStringResource) { localizedStringResource = message }
}
