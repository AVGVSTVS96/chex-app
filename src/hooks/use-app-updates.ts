import Constants from "expo-constants";
import { clearInitialURL } from "expo-linking";
import * as Updates from "expo-updates";
import { useEffect, useEffectEvent, useState } from "react";
import { AppState, Linking } from "react-native";

import { installLink } from "@/chex";
import type { LinkBuild } from "@/chex";
import { nativeBuild } from "@/chex/native-build";
import { useSending } from "@/hooks/use-sends";
import { useWatch } from "@/hooks/use-watch";

export const useAppUpdates = (callLive: boolean) => {
  const { isUpdatePending } = Updates.useUpdates();
  const sending = useSending();
  const [onLink, setOnLink] = useState<LinkBuild>();

  useWatch(Updates.isEnabled ? "install-link" : null, installLink.watch, setOnLink);

  const apply = useEffectEvent(() => {
    if (isUpdatePending && !callLive && !sending) {
      // WHY: A reload can replay the link that first opened the app, even after switching threads.
      clearInitialURL();
      void Updates.reloadAsync();
    }
  });

  useEffect(() => {
    apply();
  }, [isUpdatePending, callLive, sending]);

  useEffect(() => {
    if (!Updates.isEnabled) {
      return;
    }

    let last = AppState.currentState;

    const listener = AppState.addEventListener("change", (state) => {
      const fromBackground = last === "background" && state === "active";
      last = state;

      if (state !== "active") {
        return;
      }

      if (fromBackground) {
        apply();
      }

      void download();
    });

    return () => {
      listener.remove();
    };
  }, []);

  return nativeBuild(onLink, Updates.runtimeVersion, Constants.platform?.ios?.buildNumber);
};

export type NativeBuild = NonNullable<ReturnType<typeof nativeBuild>>;

const opens = async (url: string) => {
  try {
    await Linking.openURL(url);

    return true;
  } catch {
    return false;
  }
};

// WHY: hangar installs it and reopens chex in the new build; without hangar, the install link installs it.
export const install = async (build: NativeBuild) => {
  const app = Constants.expoConfig?.ios?.bundleIdentifier ?? "";

  return (
    (await opens(`hangar://update/${app}`)) ||
    (build.install !== "" && (await opens(build.install)))
  );
};

const download = async () => {
  const update = await Updates.checkForUpdateAsync().catch(() => null);

  if (update?.isAvailable === true) {
    await Updates.fetchUpdateAsync().catch(() => null);
  }
};
