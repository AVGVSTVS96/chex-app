import * as Haptics from "expo-haptics";
import { useState } from "react";

import { useHangUp, useMicHeld } from "@/call/use-call";
import { UpdateToast } from "@/components/update-toast";
import { install, useAppUpdates } from "@/hooks/use-app-updates";
import type { NativeBuild } from "@/hooks/use-app-updates";
import { useCallPreferences } from "@/hooks/use-call-preferences";
import type { Fold, Room } from "@/screens/window";
import { space } from "@/ui/tokens";

export const Update = ({ room, demo }: { room: Room; demo: NativeBuild | undefined }) => {
  const onCall = useMicHeld();
  const hangUp = useHangUp();
  const { haptics } = useCallPreferences();
  const build = useAppUpdates(onCall) ?? demo;
  const [notNow, setNotNow] = useState<number>();

  if (!build || build.version === notNow) {
    return null;
  }

  return (
    <UpdateToast
      build={build}
      place={{ ...spanOf(room), top: room.insets.top + space[2] }}
      endsCall={onCall}
      onInstall={async () => {
        if (process.env.EXPO_OS === "ios" && haptics) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }

        if (onCall) {
          await hangUp().catch(() => null);
        }

        return await install(build);
      }}
      onDismiss={() => {
        setNotNow(build.version);
      }}
    />
  );
};

// WHY: the Duo's hinge is a gap in the screen, so the toast keeps to the page before it, beside the side column.
const spanOf = ({ size, insets: { left, right }, fold }: Room) => {
  const end = size.width - right;

  return { left, width: Math.min(end, hingeOf(fold) ?? end) - left };
};

const hingeOf = (fold: Fold | undefined) => (fold && "x" in fold ? fold.x : undefined);
