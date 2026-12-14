import Foundation
#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

private final class Worker: URLProtocol {
  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}

  override func startLoading() {
    let url = request.url!
    let scenario = url.host!
    precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer check")
    let body: String
    if request.httpMethod == "POST" {
      precondition(url.path == "/v2/tasks")
      body = #"{"task":{"id":"tk_one","sessionId":"hs_one"}}"#
    } else {
      precondition(request.httpMethod == "GET" && url.path == "/v2/tasks/tk_one/chat")
      let session = scenario == "changed" ? "hs_two" : "hs_one"
      let run = scenario == "stopped" ? 1 : 0
      let first = #"{"id":"in_one","from":"me","text":"Order flowers"}"#
      let reply = #"{"id":"hs_one:4","from":"chex","text":"Ordered tulips."}"#
      var turns = [first, reply]
      var waiting = "[]"
      switch scenario {
      case "queued":
        if url.query == nil {
          turns = [first]
          waiting = #"[{"id":"in_one"}]"#
        } else {
          precondition(url.query == "after=42")
        }
      case "forwarded":
        turns.insert(#"{"id":"in_two","from":"chex","text":"From General"}"#, at: 1)
      case "followup":
        turns.insert(#"{"id":"in_two","from":"me","text":"Something else"}"#, at: 1)
      case "question":
        turns[1] = #"{"id":"hs_one:4","from":"chex","text":"Which flowers?","ask":{"state":"open"}}"#
      default: break
      }
      body = """
        {"session":"\(session)","run":\(run),"version":42,
         "turns":[\(turns.joined(separator: ","))],"waiting":\(waiting)}
        """
    }
    let failed = scenario == "offline" || (scenario == "lost" && request.httpMethod == "GET")
    let response = HTTPURLResponse(url: url, statusCode: failed ? 503 : 200, httpVersion: nil, headerFields: nil)!
    client!.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client!.urlProtocol(self, didLoad: Data(body.utf8))
    client!.urlProtocolDidFinishLoading(self)
  }
}

@main
struct SiriTaskTests {
  static func main() async throws {
    precondition(URLProtocol.registerClass(Worker.self))
    func ask(_ scenario: String) async throws -> String {
      let task = SiriTask(url: URL(string: "https://\(scenario)")!, token: "check")
      return try await task.ask("Order flowers") { stage in
        if scenario == "dismissed" && stage == .received {
          withUnsafeCurrentTask { $0?.cancel() }
        }
      }
    }

    let reply = try await ask("queued")
    precondition(reply == "Ordered tulips.")
    let question = try await ask("question")
    precondition(question == "Which flowers? Answer in Chex Tasks.")
    for scenario in ["changed", "stopped", "forwarded", "followup", "lost"] {
      let receipt = try await ask(scenario)
      precondition(receipt == "Chex received your request. Open Tasks in Chex to follow up.")
    }
    do {
      _ = try await ask("offline")
      fatalError("No receipt without a successful POST")
    } catch is URLError {}
    do {
      _ = try await ask("dismissed")
      fatalError("Dismissing Siri must end the wait")
    } catch is CancellationError {}
  }
}
