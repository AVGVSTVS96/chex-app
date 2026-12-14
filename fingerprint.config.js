const { createHash } = require("node:crypto");

module.exports = {
  sourceSkips: [
    "PackageJsonScriptsAll",
    "ExpoConfigVersions",
    "ExpoConfigRuntimeVersionIfString",
    "EasJson",
    "Easignore",
    "AutolinkingConfigPaths",
  ],
  extraSources: [
    { type: "dir", filePath: "plugins/siri", reasons: ["with-siri copies it into the app"] },
    {
      type: "contents",
      id: "siri-connection",
      contents: createHash("sha256")
        .update(
          JSON.stringify([process.env.EXPO_PUBLIC_CHEX_URL, process.env.EXPO_PUBLIC_CHEX_TOKEN]),
        )
        .digest("hex"),
      reasons: ["Siri connects to Chex without loading the JS bundle"],
    },
    {
      type: "dir",
      filePath: "assets/live-activity",
      reasons: ["with-activity-orbs copies it into the Live Activity"],
    },
  ],
};
