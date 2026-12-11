import { useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { connectPeek, nextPaint } from "@/chex";

export { isStandInServer } from "@/chex";

export const usePeek = () => {
  const router = useRouter();
  const [epoch, setEpoch] = useState(0);

  useEffect(
    () =>
      connectPeek(async ({ href, remount }) => {
        router.replace(href);

        if (remount) {
          await nextPaint();
          setEpoch((current) => current + 1);
        }
      }),
    [router],
  );

  return epoch;
};
