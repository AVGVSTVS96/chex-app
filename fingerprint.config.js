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
    {
      type: "dir",
      filePath: "assets/live-activity",
      reasons: ["with-activity-orbs copies it into the Live Activity"],
    },
  ],
};
