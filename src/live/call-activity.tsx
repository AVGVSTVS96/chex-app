import { Button, HStack, Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  activityBackgroundTint,
  background,
  buttonStyle,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  resizable,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity } from "expo-widgets";
import type { ColorValue } from "react-native";

import type { activityState } from "@/call/activity";

export interface CallActivityProps {
  orb: string;
  state: ReturnType<typeof activityState>;
  since: number;
  outcome?: string;
  bad?: boolean | undefined;
}

const CallActivity = (props: CallActivityProps) => {
  "widget";

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- a 'widget' function runs alone as a string in the widget extension, so what it calls lives inside it
  const color = (dark: string, light: string) =>
    // SAFETY: DynamicColorIOS makes this same { dynamic } object and types it ColorValue.
    // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- the widget extension has no DynamicColorIOS to make this ColorValue
    ({ dynamic: { dark, light } }) as unknown as ColorValue;

  const text = color("#F5F5F5", "#0A0A0A");
  const secondary = color("#A1A1A6", "#6E6E73");
  const { state } = props;
  const muted = state === "muted" || state === "paused";
  const finished = state === "ending" || state === "ended";
  const connecting = state === "connecting" || state === "reconnecting";
  const micSymbol = muted ? "mic.slash.fill" : "mic.fill";
  const micFill = muted ? color("#363636", "#D9D9DE") : color("#202020", "#EEEEF0");

  const orb = (size: number) => (
    <Image assetName={props.orb} modifiers={[resizable(), frame({ width: size, height: size })]} />
  );

  const timer = (size: number, width: number, alignment: "leading" | "trailing") => (
    <Text
      timerInterval={{ lower: new Date(props.since), upper: new Date(props.since + 86_400_000) }}
      countsDown={false}
      modifiers={[
        font({ size }),
        monospacedDigit(),
        multilineTextAlignment(alignment),
        foregroundStyle(alignment === "trailing" ? text : secondary),
        frame({ width, alignment }),
      ]}
    />
  );

  const status = {
    connecting: "Connecting",
    reconnecting: "Reconnecting",
    paused: "Paused",
    ending: "Ending",
    ended: props.outcome,
    live: undefined,
    muted: undefined,
  }[state];

  const subtitle =
    status === undefined ? (
      timer(15, 64, "leading")
    ) : (
      <Text
        modifiers={[
          font({ size: 15 }),
          foregroundStyle(props.bad === true ? color("#F0A5A8", "#D93A42") : secondary),
        ]}
      >
        {status}
      </Text>
    );

  const title = (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: 17, weight: "semibold" }), foregroundStyle(text)]}>chex</Text>
      {subtitle}
    </VStack>
  );

  const control = (target: "mute" | "end", size: number) => {
    const end = target === "end";
    const micLabel = muted ? "Unmute microphone" : "Mute microphone";

    return (
      <Button
        target={target}
        modifiers={[buttonStyle("plain"), accessibilityLabel(end ? "End call" : micLabel)]}
      >
        <Image
          systemName={end ? "xmark" : micSymbol}
          size={size * 0.38}
          color={end ? color("#080808", "#FAFAFA") : text}
          modifiers={[
            frame({ width: size, height: size }),
            background(end ? color("#F9F9F9", "#0A0A0A") : micFill, shapes.circle()),
          ]}
        />
      </Button>
    );
  };

  const controls = (size: number) =>
    finished ? null : (
      <HStack spacing={10}>
        {connecting ? null : control("mute", size)}
        {control("end", size)}
      </HStack>
    );

  const compact = () => {
    if (connecting) {
      return <Image systemName="arrow.triangle.2.circlepath" color={text} size={14} />;
    }

    if (muted) {
      return <Image systemName="mic.slash.fill" color={text} size={14} />;
    }

    return timer(15, 44, "trailing");
  };

  return {
    banner: (
      <HStack
        spacing={14}
        modifiers={[padding({ all: 16 }), activityBackgroundTint(color("#000000", "#FFFFFF"))]}
      >
        {orb(48)}
        {title}
        <Spacer />
        {controls(44)}
      </HStack>
    ),
    compactLeading: orb(24),
    compactTrailing: finished ? null : compact(),
    minimal: orb(24),
    expandedLeading: (
      <HStack spacing={12} modifiers={[padding({ leading: 6, top: 6 })]}>
        {orb(44)}
        {title}
      </HStack>
    ),
    expandedTrailing: (
      <HStack modifiers={[padding({ trailing: 6, top: 6 })]}>{controls(44)}</HStack>
    ),
  };
};

export default createLiveActivity("CallActivity", CallActivity);
