import Foundation
#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

struct SiriTask {
  let url: URL
  let token: String

  private struct Created: Decodable {
    struct Work: Decodable {
      let id: String
      let sessionId: String
    }
    let task: Work
  }

  private struct Chat: Decodable {
    struct Turn: Decodable {
      struct Ask: Decodable { let state: String }
      let id: String
      let from: String
      let text: String
      let ask: Ask?
      let cancelled: Bool?
      let uncertain: Bool?
    }
    let session: String
    let run: Int
    let version: Int64
    let turns: [Turn]
    let waiting: [TurnID]
    struct TurnID: Decodable { let id: String }
  }

  enum Stage { case received, delivered }

  // Only the task's Stop control stops work. Dismissing Siri ends the wait.
  func ask(_ words: String, progress: (Stage) -> Void) async throws -> String {
    let tasks = url.appending(path: "v2/tasks")
    let deadline = Date().addingTimeInterval(22)
    var post = URLRequest(url: tasks)
    post.timeoutInterval = 10
    post.httpMethod = "POST"
    post.setValue("application/json", forHTTPHeaderField: "Content-Type")
    post.httpBody = try JSONEncoder().encode(["subject": words, "key": "siri-\(UUID())"])
    let created: Created = try await read(post)
    let task = created.task
    progress(.received)

    let receipt = "Chex received your request. Open Tasks in Chex to follow up."
    let chat = tasks.appending(component: task.id).appending(path: "chat")
    var next = chat
    while deadline.timeIntervalSinceNow > 0.5 {
      try Task.checkCancellation()
      var request = URLRequest(url: next)
      request.timeoutInterval = deadline.timeIntervalSinceNow
      guard let page: Chat = try? await read(request) else {
        try Task.checkCancellation()
        return receipt
      }
      // A fresh task starts on run zero. A stop, restart, forward or follow-up can
      // make a later reply ambiguous even in this task's own session.
      guard page.session == task.sessionId, page.run == 0,
        let first = page.turns.first, first.from == "me", first.text == words,
        first.cancelled != true, first.uncertain != true
      else { return receipt }
      if !page.waiting.contains(where: { $0.id == first.id }) {
        progress(.delivered)
        if let reply = page.turns.dropFirst().first {
          guard reply.from == "chex", reply.id.hasPrefix("\(task.sessionId):"),
            !reply.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
          else { return receipt }
          if let ask = reply.ask {
            return ask.state == "open" ? "\(reply.text) Answer in Chex Tasks." : receipt
          }
          return reply.text
        }
      }
      next = chat.appending(queryItems: [URLQueryItem(name: "after", value: String(page.version))])
    }
    return receipt
  }

  private func read<T: Decodable>(_ request: URLRequest) async throws -> T {
    var request = request
    request.cachePolicy = .reloadIgnoringLocalCacheData
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue("chex-app", forHTTPHeaderField: "User-Agent")
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode)
    else { throw URLError(.badServerResponse) }
    return try JSONDecoder().decode(T.self, from: data)
  }
}
