import { RNHostView, Row } from "@expo/ui";
import { ColorPicker } from "@expo/ui/swift-ui";
import { accessibilityLabel, frame, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";
import { Pressable, View, useColorScheme } from "react-native";

import { PERSONA_MODELS } from "@/components/persona/animation";
import { OPAL_PALETTES, PERSONA_COLORS, PERSONA_VARIANTS } from "@/components/persona/variants";
import type { PersonaVariant } from "@/components/persona/variants";
import type { CallPreferences } from "@/hooks/use-call-preferences";
import { circle, hairline, theme } from "@/theme";
import { calls, metrics } from "@/ui/tokens";

const SLOTS = OPAL_PALETTES.length;
const MIN_GAP = 4;
const { swatch } = calls.settings;
const ORIGINAL_OPAL = "linear-gradient(135deg, #2FB5AD, #9B4DD6 50%, #F07B3F)";

interface Layout {
  width: number;
  size: number;
  gap: number;
}

export const PersonaColors = ({
  persona,
  preferences,
  width,
  onSelect,
}: {
  persona: PersonaVariant;
  preferences: CallPreferences;
  width: number;
  onSelect: () => void;
}) => {
  const light = useColorScheme() === "light";
  const inner = width - 2 * metrics.rowInset;
  const size = Math.min(swatch.size, Math.floor((inner - MIN_GAP * (SLOTS - 1)) / SLOTS));
  const gap = (inner - SLOTS * size) / (SLOTS - 1);
  const layout = { width, size, gap };

  if (persona === "opal") {
    return (
      <SwatchRow layout={layout} label="Opal colors">
        {OPAL_PALETTES.map((option) => (
          <Swatch
            key={option.id}
            color={option.swatch ?? undefined}
            label={option.label}
            layout={layout}
            selected={option.id === preferences.opalPalette}
            onPress={() => {
              onSelect();
              preferences.setOpalPalette(option.id);
            }}
          />
        ))}
      </SwatchRow>
    );
  }

  if (!PERSONA_MODELS[persona].dynamicColor) {
    const { label } = PERSONA_VARIANTS.find(({ id }) => id === persona) ?? PERSONA_VARIANTS[0];

    return (
      <SwatchRow
        layout={layout}
        label={`${label} keeps its own color`}
        inert
        trailing={
          <RNHostView matchContents>
            <SkeletonSwatch size={size} />
          </RNHostView>
        }
      >
        {PERSONA_COLORS.map((preset) => (
          <SkeletonSwatch key={preset.id} size={size} />
        ))}
      </SwatchRow>
    );
  }

  const color = preferences.personaColor;
  const custom = !PERSONA_COLORS.some((preset) => preset.id === color);

  return (
    <SwatchRow
      layout={layout}
      label="Persona color"
      trailing={
        <ColorPicker
          selection={color}
          supportsOpacity={false}
          onSelectionChange={(next) => {
            preferences.setPersonaColor(next.slice(0, 7).toUpperCase());
          }}
          modifiers={[
            labelsHidden(),
            frame({ width: size, height: size }),
            accessibilityLabel(custom ? "Custom color, selected" : "Custom color"),
          ]}
        />
      }
    >
      {PERSONA_COLORS.map((preset) => (
        <Swatch
          key={preset.id}
          color={light ? preset.light : preset.id}
          label={light && "lightLabel" in preset ? preset.lightLabel : preset.label}
          layout={layout}
          selected={preset.id === color}
          onPress={() => {
            onSelect();
            preferences.setPersonaColor(preset.id);
          }}
        />
      ))}
    </SwatchRow>
  );
};

const SwatchRow = ({
  layout: { width, gap },
  label,
  inert = false,
  trailing,
  children,
}: {
  layout: Layout;
  label: string;
  inert?: boolean;
  trailing?: ReactNode;
  children: ReactNode;
}) => (
  <Row
    alignment="center"
    spacing={gap}
    style={{ width, height: swatch.row, paddingHorizontal: metrics.rowInset }}
  >
    <RNHostView matchContents>
      <View
        accessible={inert}
        accessibilityRole={inert ? undefined : "radiogroup"}
        accessibilityLabel={label}
        style={{ flexDirection: "row", gap }}
      >
        {children}
      </View>
    </RNHostView>
    {trailing}
  </Row>
);

const Swatch = ({
  color,
  label,
  selected,
  onPress,
  layout: { size, gap },
}: {
  color?: string | undefined;
  label: string;
  selected: boolean;
  onPress: () => void;
  layout: Layout;
}) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityLabel={label}
    accessibilityState={{ selected }}
    onPress={onPress}
    hitSlop={gap / 2}
    style={({ pressed }) => ({
      ...circle(size),
      borderWidth: hairline,
      borderColor: theme.hair,
      backgroundColor: color,
      experimental_backgroundImage: (color ?? "") === "" ? ORIGINAL_OPAL : undefined,
      transform: [{ scale: pressed ? swatch.pressed : 1 }],
    })}
  >
    {selected && (
      <View
        pointerEvents="none"
        style={{
          ...circle(size + 2 * swatch.off),
          position: "absolute",
          left: -swatch.off - hairline,
          top: -swatch.off - hairline,
          borderWidth: swatch.ring,
          borderColor: theme.secondary,
        }}
      />
    )}
  </Pressable>
);

const SkeletonSwatch = ({ size }: { size: number }) => (
  <View style={{ ...circle(size), backgroundColor: theme.selected }} />
);
