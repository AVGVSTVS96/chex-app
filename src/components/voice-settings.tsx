import { Column, Icon, Row, Spacer } from "@expo/ui";
import {
  BottomSheet,
  Button as NativeButton,
  Group as SheetContent,
  ScrollView,
  TextField,
  Toggle,
  ZStack,
  useNativeState,
} from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityIdentifier,
  accessibilityLabel,
  animation,
  background,
  buttonBorderShape,
  buttonStyle,
  clipped,
  controlSize,
  frame,
  labelsHidden,
  labelStyle,
  lineLimit,
  offset,
  padding,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { useIsFocused } from "expo-router";
import { useContext, useEffect, useRef, useState } from "react";
import { DynamicColorIOS, StyleSheet, View, useColorScheme } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";

import { settingsSplit } from "@/calls/arrange";
import { Persona, preloadPersonas } from "@/components/persona";
import { PersonaColors } from "@/components/persona-colors";
import {
  PERSONA_VARIANTS,
  isPersonaVariant,
  opalPaletteInput,
  personaAura,
  personaColorOnLight,
} from "@/components/persona/variants";
import type { PersonaVariant } from "@/components/persona/variants";
import { SelectionCarousel } from "@/components/selection-carousel";
import { Group, PickerRow, Separator, SettingRow, groupHeight } from "@/components/settings-list";
import { REACTIONS } from "@/hooks/use-call-preferences";
import type { CallPreferences, Reaction } from "@/hooks/use-call-preferences";
import { NotificationSettings } from "@/hooks/use-notifications";
import type { TalkSettings } from "@/hooks/use-talk";
import { useVoicePreview } from "@/hooks/use-voice-preview";
import { UNSET, WORDS_LIMIT } from "@/live/talk";
import type { Talk } from "@/live/talk";
import { VOICES, isLiveVoice } from "@/live/voices";
import type { LiveVoice } from "@/live/voices";
import { heard, motion } from "@/motion";
import type { Room } from "@/screens/window";
import { hairline, theme } from "@/theme";
import { Host } from "@/ui/host";
import { Text } from "@/ui/text";
import { calls, material, metrics, radius, space } from "@/ui/tokens";

import { spanWindow } from "../../modules/sheet";

interface Props {
  page: "settings" | "voice" | undefined;
  room: Room;
  top: number;
  pane: SharedValue<number>;
  onVoice: () => void;
  voice: LiveVoice;
  onVoiceChange: (voice: LiveVoice) => void;
  voiceEnabled: boolean;
  voiceLocked: boolean;
  persona: PersonaVariant;
  onPersonaChange: (persona: PersonaVariant) => void;
  personaEnabled: boolean;
  preferences: CallPreferences;
  talk: TalkSettings;
}

const voiceOptions = VOICES.map((voice) => ({
  ...voice,
  description: "accent" in voice ? voice.accent : "Swipe to hear each voice",
}));

const PHRASE = [
  { level: 0.9, pitch: -0.2, tone: 0.2 },
  { level: 0.35, pitch: -0.35, tone: -0.1 },
  { level: 0.75, pitch: 0.1, tone: 0.3 },
  { level: 0.25, pitch: 0.35, tone: 0 },
  { level: 0.6, pitch: 0.9, tone: 0.5 },
  { level: 0, pitch: 0, tone: 0 },
];

const { settings } = calls;
const { hear } = settings;

const SHORT_PREVIEW = settings.orb.cover + settings.orb.around;
const ROWS_TOP = space[6];
const ROWS_BOTTOM = 26;
const PERSONA_PAGE = 90;
const HEADER_TOP = space[4];
const HEADER = 44;

const PERSONA_PANE_BAR = 60;

const ROWS =
  settings.swatch.row + groupHeight(1) + hairline + metrics.groupSpacing + groupHeight(4);

const WORDS_SHEET = 260;

const voiceSummary = (voice: string, talk: Talk | undefined) => {
  const personality = talk?.personalities.find(
    ({ id }) => id === (talk.settings.personality ?? UNSET.personality),
  );

  return personality && personality.id !== UNSET.personality
    ? `${voice} · ${personality.label}`
    : voice;
};

const sizesOf = (room: Room, top: number) => {
  const { size, fold, insets } = room;
  const { bottom } = insets;
  const height = size.height - top - bottom;
  const split = settingsSplit(room, top);
  const two = split !== undefined;
  const width = size.width - (split ?? 0);
  const rowsWidth = Math.min(width - 2 * metrics.rowInset, 480);
  const carouselWidth = Math.min((split ?? size.width) - 2 * metrics.gutter, 380);
  const stacked = fold && "y" in fold ? fold.y - top : height - ROWS - ROWS_TOP - ROWS_BOTTOM;
  const personaHeight = two ? height : Math.max(0, stacked);

  const preview = Math.max(
    SHORT_PREVIEW,
    Math.min(260, personaHeight - PERSONA_PAGE - PERSONA_PANE_BAR - ROWS_TOP),
  );

  const orbSize = Math.min(settings.orb.roomy, preview - settings.orb.around);

  return { width, rowsWidth, carouselWidth, personaHeight, preview, orbSize, split, two };
};

export const VoiceSettings = ({
  page,
  room,
  top,
  pane,
  onVoice,
  voice,
  onVoiceChange,
  voiceEnabled,
  voiceLocked,
  persona,
  onPersonaChange,
  personaEnabled,
  preferences,
  talk,
}: Props) => {
  const isPresented = page !== undefined;
  const onVoicePage = page === "voice";
  const focused = useIsFocused();
  const light = useColorScheme() === "light";

  const { width, rowsWidth, carouselWidth, personaHeight, preview, orbSize, split, two } = sizesOf(
    room,
    top,
  );

  const {
    size,
    insets: { bottom },
  } = room;

  const [take, setTake] = useState(0);
  const selectedVoice = VOICES.find((option) => option.id === voice) ?? VOICES[0];
  const reducedMotion = useReducedMotion();
  const level = useSharedValue(0);
  const pitch = useSharedValue(0);
  const tone = useSharedValue(0);
  const reaction = REACTIONS.find(({ id }) => id === preferences.reaction) ?? REACTIONS[0];

  const voiceLine = voiceSummary(selectedVoice.label, talk.talk);
  const notifications = useContext(NotificationSettings);

  const orbStyle = useAnimatedStyle(() => ({
    transform: heard(reaction.amount, orbSize, level.get(), pitch.get(), tone.get()),
  }));

  const speak = () => {
    level.set(withSequence(...PHRASE.map((step) => withSpring(step.level, motion.reaction))));
    pitch.set(withSequence(...PHRASE.map((step) => withSpring(step.pitch, motion.tone))));
    tone.set(withSequence(...PHRASE.map((step) => withSpring(step.tone, motion.tone))));
  };

  useVoicePreview(voice, focused && onVoicePage && voiceEnabled, take);

  const haptic = (enabled?: boolean) => {
    if (enabled ?? preferences.haptics) {
      void Haptics.selectionAsync();
    }
  };

  const slide = (shown: boolean, away: number, alignment: "top" | "center") => [
    frame({ maxWidth: Infinity, maxHeight: Infinity, alignment }),
    background(theme.sheet),
    offset({ x: shown ? 0 : away }),
    animation(motion.page, onVoicePage),
    accessibilityHidden(!shown),
  ];

  useEffect(() => {
    if (isPresented) {
      preloadPersonas(PERSONA_VARIANTS.map((option) => option.id));
    }
  }, [isPresented]);

  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(pane.get(), [0.25, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const carousel = (
    <SelectionCarousel
      options={PERSONA_VARIANTS}
      value={persona}
      width={carouselWidth}
      height={PERSONA_PAGE}
      preview={
        <Animated.View style={orbStyle}>
          <Persona
            variant={persona}
            size={orbSize / calls.orb.drawn}
            state="idle"
            paused={!isPresented || !focused}
            color={preferences.personaColor}
            palette={opalPaletteInput(preferences.opalPalette)}
          />
        </Animated.View>
      }
      previewHeight={preview}
      enabled={personaEnabled}
      label="Persona appearance"
      testID="persona-carousel"
      onChange={(next) => {
        if (!personaEnabled || !isPersonaVariant(next)) {
          return;
        }

        haptic();
        onPersonaChange(next);
      }}
    />
  );

  const rows = (
    <>
      <Group width={rowsWidth}>
        <PersonaColors
          persona={persona}
          preferences={preferences}
          width={rowsWidth}
          onSelect={() => {
            haptic();
          }}
        />
        <Separator />
        <PickerRow
          icon="mic"
          title="Reacts to you"
          width={rowsWidth}
          choices={REACTIONS}
          selection={preferences.reaction}
          onChange={(next: Reaction) => {
            haptic();
            preferences.setReaction(next);

            if (!reducedMotion) {
              speak();
            }
          }}
          label="How much the orb reacts to your voice"
          testID="reaction-picker"
        />
      </Group>
      <Group width={rowsWidth}>
        <SettingRow
          icon="waveform"
          title="Voice"
          width={rowsWidth}
          label={`Voice, ${voiceLine}. Hear and change the voice and how it talks`}
          onPress={onVoice}
          testID="voice-row"
        >
          <Text tone="secondary" modifiers={[lineLimit(1)]}>
            {voiceLine}
          </Text>
          <Icon name="chevron.right" size={metrics.symbol.pick} color={theme.tertiary} />
        </SettingRow>
        <Separator />
        <SettingRow icon="speaker.wave.2" title="Call sounds" width={rowsWidth}>
          <Toggle
            isOn={preferences.sounds}
            onIsOnChange={(on) => {
              haptic();
              preferences.setSounds(on);
            }}
            testID="sounds-toggle"
            modifiers={[labelsHidden(), tint(theme.switchOn), accessibilityLabel("Call sounds")]}
          />
        </SettingRow>
        <Separator />
        <SettingRow icon="hand.tap" title="Haptics" width={rowsWidth}>
          <Toggle
            isOn={preferences.haptics}
            onIsOnChange={(on) => {
              haptic(on);
              preferences.setHaptics(on);
            }}
            testID="haptics-toggle"
            modifiers={[labelsHidden(), tint(theme.switchOn), accessibilityLabel("Haptics")]}
          />
        </SettingRow>
        <Separator />
        <SettingRow
          icon="bell"
          title="Notifications"
          width={rowsWidth}
          onPress={notifications.press}
          testID="notifications-row"
        >
          <Text tone="secondary" modifiers={[lineLimit(1)]}>
            {notifications.status}
          </Text>
          <Icon name="chevron.right" size={metrics.symbol.pick} color={theme.tertiary} />
        </SettingRow>
      </Group>
    </>
  );

  const voices = (
    <VoicePage
      width={rowsWidth}
      tint={auraOf(persona, preferences, light)}
      voice={voice}
      enabled={voiceEnabled}
      locked={voiceLocked}
      talk={talk}
      onTalk={haptic}
      onPress={() => {
        setTake((count) => count + 1);
      }}
      onChange={(next) => {
        if (!voiceEnabled || !isLiveVoice(next)) {
          return;
        }

        haptic();
        onVoiceChange(next);
      }}
    />
  );

  const align = two ? "center" : "top";

  // WHY: on one page Voice takes the persona’s place too. Beside the rows the persona stays.
  const showPersona = two || !onVoicePage;

  return (
    <Animated.View
      testID="settings-place"
      pointerEvents={isPresented ? "auto" : "none"}
      accessibilityElementsHidden={!isPresented}
      importantForAccessibility={isPresented ? "auto" : "no-hide-descendants"}
      style={[StyleSheet.absoluteFill, fade]}
    >
      <Host seedColor={theme.tint} style={{ flex: 1 }}>
        <ZStack
          alignment="topLeading"
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity }),
            padding({ top, bottom }),
            accessibilityElement("contain"),
            accessibilityIdentifier("voice-settings-sheet"),
          ]}
        >
          {showPersona && (
            <Column
              alignment="center"
              spacing={0}
              modifiers={[frame({ width: split ?? size.width, height: personaHeight })]}
            >
              {carousel}
            </Column>
          )}
          <ZStack
            alignment="center"
            modifiers={[
              frame({ maxWidth: Infinity, maxHeight: Infinity }),
              clipped(),
              padding({ leading: split ?? 0, top: two || !showPersona ? 0 : personaHeight }),
            ]}
          >
            <Column
              alignment="center"
              spacing={metrics.groupSpacing}
              modifiers={[
                ...(two ? [] : [padding({ top: ROWS_TOP })]),
                ...slide(!onVoicePage, -width / 3, align),
              ]}
            >
              {rows}
            </Column>
            <Column alignment="center" spacing={0} modifiers={slide(onVoicePage, width, align)}>
              {voices}
            </Column>
          </ZStack>
        </ZStack>
      </Host>
    </Animated.View>
  );
};

const VoicePage = ({
  width,
  tint: heardIn,
  voice,
  enabled,
  locked,
  talk: { talk, failure, change },
  onTalk,
  onPress,
  onChange,
}: {
  width: number;
  tint: string;
  voice: LiveVoice;
  enabled: boolean;
  locked: boolean;
  talk: TalkSettings;
  onTalk: () => void;
  onPress: () => void;
  onChange: (next: string) => void;
}) => (
  <ScrollView
    showsIndicators={false}
    modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
  >
    <Column alignment="center" spacing={0} modifiers={[padding({ bottom: space[6] })]}>
      <SelectionCarousel
        options={voiceOptions}
        value={voice}
        width={width}
        height={PERSONA_PAGE}
        preview={<Hear color={heardIn} />}
        previewHeight={hear.room}
        enabled={enabled}
        disabledHint={locked ? "End the conversation to change voices." : "Loading your voice…"}
        label="Voice"
        testID="voice-carousel"
        onPress={onPress}
        onChange={onChange}
      />
      <Column
        alignment="start"
        spacing={metrics.groupSpacing}
        modifiers={[padding({ top: metrics.groupSpacing })]}
      >
        <Group width={width}>
          <PickerRow
            icon="face.smiling"
            title="Personality"
            width={width}
            choices={talk?.personalities ?? []}
            selection={talk?.settings.personality ?? UNSET.personality}
            onChange={(next: string) => {
              onTalk();
              change({ personality: next });
            }}
            enabled={!!talk}
            label="How chex comes across on calls"
            testID="personality-picker"
          />
          <Separator />
          <PickerRow
            icon="speedometer"
            title="Pace"
            width={width}
            choices={talk?.paces ?? []}
            selection={talk?.settings.pace ?? UNSET.pace}
            onChange={(next: string) => {
              onTalk();
              change({ pace: next });
            }}
            enabled={!!talk}
            label="How fast chex talks on calls"
            testID="pace-picker"
          />
          <Separator />
          <Words
            width={width}
            words={talk?.settings.words}
            enabled={!!talk}
            onSave={(words) => {
              change({ words });
            }}
          />
        </Group>
        <Text
          variant="caption"
          tone="secondary"
          modifiers={[lineLimit(1), padding({ leading: metrics.rowInset })]}
        >
          {failure ?? "For every call, phone calls too."}
        </Text>
      </Column>
    </Column>
  </ScrollView>
);

const auraOf = (persona: PersonaVariant, preferences: CallPreferences, light: boolean) => {
  const aura = personaAura(persona, preferences.personaColor, preferences.opalPalette);

  return light ? personaColorOnLight(aura) : aura;
};

// WHY: the voice's preview is a glass pill of seven bars in the persona's color; a tap on its page plays the voice again.
const Hear = ({ color }: { color: string }) => (
  <View style={styles.hear}>
    {hear.bars.map((bar, at) => (
      <View
        key={at}
        style={{
          width: hear.bar,
          height: bar,
          borderRadius: hear.bar / 2,
          backgroundColor: color,
        }}
      />
    ))}
  </View>
);

const Words = ({
  width,
  words,
  enabled,
  onSave,
}: {
  width: number;
  words: string | undefined;
  enabled: boolean;
  onSave: (words: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const text = useNativeState("");
  const draft = useRef("");

  const close = () => {
    setOpen(false);

    if (draft.current.trim() !== (words ?? "")) {
      onSave(draft.current.trim());
    }
  };

  return (
    <>
      <SettingRow
        icon="text.quote"
        title="Your words"
        width={width}
        label={
          words === undefined ? "Tell chex how to talk, in your words" : `Your words: ${words}`
        }
        onPress={() => {
          if (enabled) {
            draft.current = words ?? "";
            text.set(draft.current);
            setOpen(true);
          }
        }}
        testID="words-row"
      >
        <Text tone="secondary" modifiers={[lineLimit(1)]}>
          {words ?? "Add"}
        </Text>
        <Icon name="chevron.right" size={metrics.symbol.pick} color={theme.tertiary} />
      </SettingRow>
      <BottomSheet
        isPresented={open}
        onIsPresentedChange={(presented) => {
          if (!presented) {
            close();
          }
        }}
      >
        <SheetContent
          modifiers={[
            presentationDetents([{ height: WORDS_SHEET }]),
            spanWindow(),
            presentationDragIndicator("visible"),
            presentationBackground(theme.sheet),
          ]}
        >
          <Column
            alignment="center"
            spacing={space[4]}
            modifiers={[
              padding({ top: HEADER_TOP, leading: metrics.gutter, trailing: metrics.gutter }),
              frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
            ]}
          >
            <Row alignment="center" spacing={0} style={{ height: HEADER }}>
              <Spacer style={{ width: HEADER }} />
              <Spacer flexible />
              <Text variant="headline">Your words</Text>
              <Spacer flexible />
              <NativeButton
                label="Done"
                systemImage="checkmark"
                onPress={close}
                testID="words-done"
                modifiers={[
                  labelStyle("iconOnly"),
                  buttonStyle("glass"),
                  buttonBorderShape("circle"),
                  controlSize("large"),
                ]}
              />
            </Row>
            <TextField
              text={text}
              autoFocus
              placeholder="Short answers, no recaps. Talk like a friend."
              axis="vertical"
              maxLength={WORDS_LIMIT}
              testID="talk-words"
              onTextChange={(next) => {
                draft.current = next;
              }}
              modifiers={[
                lineLimit({ min: 3, max: 6 }),
                padding({ all: metrics.rowInset }),
                background(theme.card, { shape: "roundedRectangle", cornerRadius: radius.inner }),
                tint(theme.accent),
                accessibilityLabel("How chex should talk, in your words"),
              ]}
            />
          </Column>
        </SheetContent>
      </BottomSheet>
    </>
  );
};

const styles = StyleSheet.create({
  hear: {
    width: hear.width,
    height: hear.height,
    borderRadius: hear.height / 2,
    borderCurve: "continuous",
    borderWidth: hairline,
    borderColor: theme.hair,
    backgroundColor: DynamicColorIOS(material.glass.fill),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: hear.gap,
  },
});
