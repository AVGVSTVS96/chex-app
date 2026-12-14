const fs = require("node:fs");
const path = require("node:path");
const { IOSConfig, withInfoPlist, withXcodeProject } = require("expo/config-plugins");

module.exports = function withSiri(config) {
  const addressed = withInfoPlist(config, (plist) => {
    const simulated = process.env.CHEX_SIMULATOR === "1";
    plist.modResults.ChexURL = simulated ? "" : (process.env.EXPO_PUBLIC_CHEX_URL ?? "");
    plist.modResults.ChexToken = simulated ? "" : (process.env.EXPO_PUBLIC_CHEX_TOKEN ?? "");

    return plist;
  });

  return withXcodeProject(addressed, (xcode) => {
    const { platformProjectRoot, projectName } = xcode.modRequest;

    for (const file of ["AskChex.swift", "SiriTask.swift"]) {
      const filepath = path.join(projectName, file);
      fs.copyFileSync(path.join(__dirname, "siri", file), path.join(platformProjectRoot, filepath));
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        project: xcode.modResults,
        groupName: projectName,
        filepath,
      });
    }

    return xcode;
  });
};
