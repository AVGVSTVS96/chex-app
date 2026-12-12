import { Column, Icon, RNHostView, Row } from "@expo/ui";
import { Rectangle, ScrollView } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityIdentifier,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { OrbBall } from "@/components/chat/orb";
import { flagOf, Signed } from "@/components/chat/pointer";
import { useChannels } from "@/hooks/use-channels";
import { selectArchived, selectChannel, useSidebar } from "@/hooks/use-sidebar";
import type { Channel } from "@/live/channels";
import { selectionOf } from "@/live/sidebar";
import { motion } from "@/motion";
import type { SidebarPlace } from "@/screens/sidebar-place";
import { hairline, theme } from "@/theme";
import { Host } from "@/ui/host";
import { Text } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

import { Press } from "../../../modules/rows";

const { side, head, row, branch } = metrics.sidebar;
const WIDE = frame({ maxWidth: Infinity, alignment: "leading" });

const pick = (channel: Channel | undefined) => () => {
  selectChannel(channel === undefined || channel.kind === "general" ? null : channel.id);
};

export const ChannelSidebar = ({ place, open }: { place: SidebarPlace; open: boolean }) => {
  const { channels } = useChannels(open);
  const { selected, thread } = useSidebar();
  const { general, named, archived, channel: active } = selectionOf(channels ?? [], selected);

  return (
    <View
      testID="sidebar"
      style={[
        styles.sidebar,
        { paddingTop: place.top, paddingLeft: place.leading, paddingBottom: place.bottom },
      ]}
    >
      <Host seedColor={theme.tint} style={styles.host}>
        <Column
          alignment="start"
          spacing={0}
          modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" })]}
        >
          <Row
            alignment="center"
            spacing={head.gap}
            modifiers={[padding({ top: head.top, leading: head.side, bottom: head.below })]}
          >
            <OrbBall size={head.mark} />
            <Text variant="heading">chex</Text>
          </Row>
          <Rectangle
            modifiers={[
              frame({ height: hairline }),
              foregroundStyle(theme.hair),
              padding({ leading: side, trailing: side }),
            ]}
          />
          <ScrollView showsIndicators={false} modifiers={[WIDE]}>
            <Column
              alignment="start"
              spacing={0}
              modifiers={[padding({ top: head.below, leading: side, trailing: side }), WIDE]}
            >
              {/* WHY: General leads even before the list has loaded, so the sidebar never opens blank. */}
              <ChannelRow
                id={general?.id ?? "general"}
                selected={active === general}
                onPress={pick(general)}
              >
                <Icon name="square.3.layers.3d" size={row.icon} color={theme.accent} />
                <Words name="General" about="Chat and updates across projects" />
              </ChannelRow>
              {named.map((channel) => (
                <Branched
                  key={channel.id}
                  channel={channel}
                  selected={active === channel}
                  onPress={pick(channel)}
                />
              ))}
              {archived.length ? (
                <Text
                  variant="caption"
                  tone="secondary"
                  modifiers={[
                    accessibilityAddTraits(["isHeader"]),
                    padding({ top: head.below, leading: row.side }),
                  ]}
                >
                  Archived
                </Text>
              ) : null}
              {archived.map((channel) => (
                <ChannelRow
                  key={channel.id}
                  id={channel.id}
                  selected={thread === channel.id}
                  onPress={() => {
                    selectArchived(channel.id);
                  }}
                >
                  <Icon name="archivebox" size={row.icon} color={theme.secondary} />
                  <Words name={channel.name} about={channel.workspace ?? undefined} />
                </ChannelRow>
              ))}
            </Column>
          </ScrollView>
        </Column>
      </Host>
    </View>
  );
};

const ChannelRow = ({
  id,
  selected,
  branched = false,
  onPress,
  children,
}: {
  id: string;
  selected: boolean;
  branched?: boolean;
  onPress: () => void;
  children: ReactNode;
}) => (
  <Press
    scale={motion.press.row.scale}
    duration={motion.press.row.duration}
    onPress={onPress}
    modifiers={[
      accessibilityIdentifier(`sidebar-channel-${id}`),
      accessibilityAddTraits(selected ? ["isSelected"] : []),
    ]}
  >
    <Row
      alignment="center"
      spacing={branched ? 0 : row.gap}
      modifiers={[
        padding({ leading: branched ? 0 : row.side, trailing: row.side }),
        frame({ height: row.height }),
        WIDE,
        ...(selected ? [background(theme.selected)] : []),
        clipShape("roundedRectangle", radius.row),
        contentShape(shapes.rectangle()),
      ]}
    >
      {children}
    </Row>
  </Press>
);

const Branched = ({
  channel,
  selected,
  onPress,
}: {
  channel: Channel;
  selected: boolean;
  onPress: () => void;
}) => {
  const sign = flagOf(channel);

  return (
    <ChannelRow id={channel.id} selected={selected} branched onPress={onPress}>
      <RNHostView matchContents>
        <View style={styles.branched}>
          <View style={styles.branch} />
        </View>
      </RNHostView>
      <Row alignment="center" spacing={row.gap} modifiers={[WIDE]}>
        <Icon name="number" size={row.icon} color={theme.secondary} />
        <Words name={channel.name} about={channel.workspace ?? channel.status ?? undefined} />
        {sign ? <Signed sign={sign} /> : null}
      </Row>
    </ChannelRow>
  );
};

const Words = ({ name, about }: { name: string; about: string | undefined }) => (
  <Column alignment="start" spacing={0} modifiers={[WIDE]}>
    <Text numberOfLines={1} variant="headline">
      {name}
    </Text>
    {about === undefined ? null : (
      <Text numberOfLines={1} variant="caption" tone="secondary">
        {about}
      </Text>
    )}
  </Column>
);

const styles = StyleSheet.create({
  sidebar: { flex: 1, backgroundColor: theme.bg },
  host: { flex: 1 },
  branched: { width: branch.inset + branch.width + branch.gap, height: row.height },
  branch: {
    position: "absolute",
    left: branch.inset,
    top: row.height / 2 - branch.rise,
    width: branch.width,
    height: branch.rise,
    borderLeftWidth: branch.stroke,
    borderBottomWidth: branch.stroke,
    borderBottomLeftRadius: branch.turn,
    borderColor: theme.tertiary,
  },
});
