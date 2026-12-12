import { VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  animation,
  Animation,
  disabled,
  opacity,
  scaleEffect,
} from "@expo/ui/swift-ui/modifiers";
import { useIsFocused } from "expo-router";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Back } from "@/components/tasks/bar";
import { useKeyboardUp } from "@/hooks/use-keyboard-up";
import { pillOf } from "@/screens/window";
import type { Rect, Room } from "@/screens/window";
import { GlassButton } from "@/ui/glass-button";
import { Host } from "@/ui/host";
import { metrics } from "@/ui/tokens";

const ABOVE_PILL = 10;
const GONE = { scale: 0.7, seconds: 0.4 };

interface Shell {
  column: boolean;
  cover: boolean;
  dock: number | undefined;
  publish: (from: string, back: Back | undefined) => void;
}

const ShellBack = createContext<Shell | null>(null);

// WHY: the side column holds one thing of the app's, Back, riding the tab bar's pill; with no column, each page keeps its own. Beside the column the dock sits 18 above the screen's foot, and 26 on the upright cover, whose home indicator is under the page.
export const Shell = ({ room, children }: { room: Room | undefined; children: ReactNode }) => {
  const [held, setHeld] = useState<{ from: string; back: Back }>();
  const pill = room && pillOf(room);
  const column = !!pill;
  const cover = !!pill && room.size.height > room.size.width;
  const dock = pill && metrics.dock[cover ? "cover" : "foot"];

  const publish = useCallback<Shell["publish"]>((from, back) => {
    setHeld((was) => {
      if (back) {
        return { from, back };
      }

      return was?.from === from ? undefined : was;
    });
  }, []);

  const shell = useMemo(() => ({ column, cover, dock, publish }), [column, cover, dock, publish]);

  return (
    <ShellBack value={shell}>
      {children}
      {pill && <ColumnBack pill={pill} back={held?.back} />}
    </ShellBack>
  );
};

export const useColumn = () => use(ShellBack)?.column === true;

export const useColumnBack = (back: Back | undefined): boolean => {
  const shell = use(ShellBack);
  const focused = useIsFocused();
  const from = useId();
  const press = useRef(back?.onPress);
  useLayoutEffect(() => {
    press.current = back?.onPress;
  });
  const to = back?.to;
  const column = shell?.column;
  const publish = shell?.publish;
  useEffect(() => {
    if (!publish || column !== true || !focused || to === undefined) {
      return;
    }

    publish(from, { to, onPress: () => press.current?.() });

    return () => {
      publish(from, undefined);
    };
  }, [publish, column, focused, from, to]);

  return column === true;
};

// WHY: with no column the tab bar lies along the page's foot, in its safe area, and the dock ends 8 above it.
export const useDockFoot = () => {
  const shell = use(ShellBack);
  const { bottom } = useSafeAreaInsets();

  return shell?.dock ?? bottom + metrics.dock.lift;
};

export const useOnCover = () => use(ShellBack)?.cover === true;

const ColumnBack = ({ pill, back }: { pill: Rect; back: Back | undefined }) => {
  const keyboard = useKeyboardUp();
  const still = useReducedMotion();
  const shown = !!back && !keyboard;

  return (
    <View
      pointerEvents={shown ? "box-none" : "none"}
      style={[styles.back, { left: pill.x, top: pill.y - ABOVE_PILL - metrics.tool }]}
    >
      <Host matchContents style={styles.button}>
        <VStack
          modifiers={[
            scaleEffect(shown ? 1 : GONE.scale),
            opacity(shown ? 1 : 0),
            disabled(!shown),
            accessibilityHidden(!shown),
            ...(still ? [] : [animation(Animation.easeInOut({ duration: GONE.seconds }), shown)]),
          ]}
        >
          <GlassButton
            icon="back"
            label={back ? `Back to ${back.to}` : "Back"}
            testID="back"
            onPress={() => back?.onPress()}
          />
        </VStack>
      </Host>
    </View>
  );
};

const styles = StyleSheet.create({
  back: { position: "absolute" },
  button: { width: metrics.tool, height: metrics.tool },
});
