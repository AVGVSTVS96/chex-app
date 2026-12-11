import { useEffect, useState } from "react";
import { StyleSheet, View, useColorScheme } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { personaOf } from "@/call/call";
import type { Call } from "@/call/call";
import { useOrbLife } from "@/call/orb";
import { useLevels } from "@/call/use-call";
import { Persona } from "@/components/persona";
import type { PersonaProps } from "@/components/persona";
import { PERSONA_MODELS } from "@/components/persona/animation";
import {
  opalPaletteInput,
  personaAura,
  personaColorOnLight,
  quieted,
} from "@/components/persona/variants";
import type { OpalPalette, PersonaVariant } from "@/components/persona/variants";
import { heard, motion } from "@/motion";
import { circle } from "@/theme";
import { calls } from "@/ui/tokens";

const SPEAKING = 0.035;
const { float, talk, ring } = motion.call;

export interface OrbLook {
  variant: PersonaVariant;
  color: string;
  palette: OpalPalette;
  reaction: number;
}

export const useSpeaking = () => {
  const [speaking, setSpeaking] = useState(false);
  useLevels(({ output }) => {
    setSpeaking(output > SPEAKING);
  });

  return speaking;
};

const mutedOf = (call: Call) => call.kind === "here" && call.mic.muted;

// WHY: muted, an orb loses its color and stops; only the personas that take a tint can be drawn quieter, so Mana and Opal just stop.
export const orbColor = (call: Call, { variant, color }: OrbLook) =>
  mutedOf(call) && PERSONA_MODELS[variant].dynamicColor ? quieted(color, calls.muted) : color;

// WHY: a persona draws its orb across three quarters of its canvas, the rest left for its glow, so the canvas is that much bigger than the orb v4 sizes.
export const Orb = ({ size, ...persona }: PersonaProps & { size: number }) => {
  const canvas = size / calls.orb.drawn;

  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: "absolute", left: (size - canvas) / 2, top: (size - canvas) / 2 }}>
        <Persona {...persona} size={canvas} />
      </View>
    </View>
  );
};

export const CallOrb = ({ call, look, size }: { call: Call; look: OrbLook; size: number }) => {
  const speaking = useSpeaking();

  return (
    <Orb
      variant={look.variant}
      size={size}
      state={personaOf(call, speaking)}
      color={orbColor(call, look)}
      palette={opalPaletteInput(look.palette)}
      paused={mutedOf(call)}
    />
  );
};

export const StageOrb = ({
  call,
  look,
  at,
}: {
  call: Call;
  look: OrbLook;
  at: { x: number; y: number };
}) => {
  const still = useReducedMotion();
  const light = useColorScheme() === "light";
  const speaking = useSpeaking();
  const muted = mutedOf(call);
  const idle = call.kind === "none";
  const { size } = calls.orb;
  const x = useSharedValue(at.x);
  const y = useSharedValue(at.y);
  const rise = useSharedValue(0);
  const swell = useSharedValue(1);
  const leaving = useSharedValue(0);

  const { level, pitch, tone } = useOrbLife(call, {
    reducedMotion: still,
    reaction: look.reaction,
  });

  useEffect(() => {
    x.set(still ? at.x : withSpring(at.x, motion.drawer));
    y.set(still ? at.y : withSpring(at.y, motion.drawer));
  }, [at.x, at.y, still, x, y]);

  useEffect(() => {
    if (!idle || still) {
      rise.set(withTiming(0, { duration: motion.breath.out }));

      return;
    }

    rise.set(
      withRepeat(
        withTiming(-float.rise, { duration: float.duration / 2, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );

    return () => {
      cancelAnimation(rise);
    };
  }, [idle, still, rise]);

  const talking = speaking && !muted && !still;

  useEffect(() => {
    if (!talking) {
      swell.set(withTiming(1, { duration: motion.breath.out }));
      leaving.set(withTiming(0, { duration: motion.breath.out }));

      return;
    }

    swell.set(
      withRepeat(
        withTiming(talk.scale, { duration: talk.duration / 2, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    leaving.set(0);
    leaving.set(
      withRepeat(withTiming(1, { duration: ring.duration, easing: Easing.out(Easing.quad) }), -1),
    );

    return () => {
      cancelAnimation(swell);
      cancelAnimation(leaving);
    };
  }, [talking, swell, leaving]);

  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() + rise.get() }],
  }));

  const body = useAnimatedStyle(() => ({
    transform: [
      { scale: swell.get() },
      ...heard(look.reaction, size, level.get(), pitch.get(), tone.get()),
    ],
  }));

  const ringOut = useAnimatedStyle(() => ({
    opacity: leaving.get() === 0 ? 0 : 1 - leaving.get(),
    transform: [{ scale: 1 + (ring.scale - 1) * leaving.get() }],
  }));

  const tint = personaAura(look.variant, look.color, look.palette);
  const worn = light ? personaColorOnLight(tint) : tint;
  const aura = muted ? quieted(worn, calls.muted) : worn;

  return (
    <Animated.View pointerEvents="none" style={[styles.at, place]}>
      <View
        style={[
          around(calls.halo.size),
          {
            experimental_backgroundImage: [
              {
                type: "radial-gradient",
                shape: "circle",
                size: "farthest-corner",
                position: { top: "50%", left: "50%" },
                colorStops: calls.halo.alpha.map((alpha, stop) => ({
                  color: `${aura}${alpha}`,
                  positions: [calls.halo.stops[stop] ?? "100%"],
                })),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          around(calls.ring.size),
          { borderWidth: calls.ring.width, borderColor: `${aura}${calls.ring.alpha}` },
          ringOut,
        ]}
      />
      <Animated.View
        accessible
        accessibilityLabel={idle ? "chex" : "chex, on a call"}
        style={[around(size), body]}
      >
        <Orb
          variant={look.variant}
          size={size}
          state={personaOf(call, speaking)}
          color={orbColor(call, look)}
          palette={opalPaletteInput(look.palette)}
          paused={muted}
        />
      </Animated.View>
    </Animated.View>
  );
};

const around = (size: number) =>
  ({ position: "absolute", left: -size / 2, top: -size / 2, ...circle(size) }) as const;

const styles = StyleSheet.create({
  at: { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
});
