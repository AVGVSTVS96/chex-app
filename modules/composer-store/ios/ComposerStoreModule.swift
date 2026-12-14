import ExpoModulesCore
import Foundation

public final class ComposerStoreModule: Module {
  // WHY: A queued keystroke must finish before Send replaces the draft or a new JS runtime reads it.
  private static let queue = DispatchQueue(label: "chex.composer", qos: .userInitiated)
  private static let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("ChexComposer", isDirectory: true)
  private static let file = directory.appendingPathComponent("state.json")

  public func definition() -> ModuleDefinition {
    Name("ComposerStore")
    Constant("directory") { Self.directory.absoluteString }

    Function("read") { () throws -> String? in
      try Self.queue.sync {
        var folder = Self.directory
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        do {
          return try String(contentsOf: Self.file, encoding: .utf8)
        } catch CocoaError.fileReadNoSuchFile {
          return nil
        }
      }
    }

    AsyncFunction("edit") { (json: String) in
      try Self.write(json)
    }.runOnQueue(Self.queue)

    Function("save") { (json: String) in
      try Self.queue.sync { try Self.write(json) }
    }
  }

  private static func write(_ json: String) throws {
    try Data(json.utf8).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }
}
