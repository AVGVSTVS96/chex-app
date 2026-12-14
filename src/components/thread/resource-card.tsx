import { Column, Icon, RNHostView, Row } from "@expo/ui";
import { Capsule } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  onTapGesture,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { Image } from "react-native";

import { Failure } from "@/components/tasks/parts";
import { preview } from "@/hooks/use-drawer";
import { useFailures } from "@/hooks/use-failures";
import { uploadOf } from "@/hooks/use-media";
import { isPicture } from "@/live/drawer";
import { factsOf, picturedAs } from "@/live/files";
import type { ReplyFile } from "@/live/tasks";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

const { card } = metrics.thread;
const { picture, page } = card;

export const ResourceCard = ({
  file,
  onPress,
}: {
  file: ReplyFile;
  onPress?: (() => void) | undefined;
}) => {
  const facts = factsOf(file);
  const { attempt, failed } = useFailures();

  const openFile = () => {
    void attempt(file.id, "Not opened", async () => {
      await preview({ upload: file.id, picture: isPicture(file) }, file.name);
    });
  };

  return (
    <Row
      alignment="center"
      spacing={card.gap}
      modifiers={[
        padding({ leading: card.pad, trailing: card.trailing, top: card.pad, bottom: card.pad }),
        frame({ maxWidth: card.widest, alignment: "leading" }),
        background(theme.card),
        clipShape("roundedRectangle", radius.card),
        contentShape(shapes.rectangle()),
        accessibilityElement("combine"),
        accessibilityLabel(`${file.name}, ${facts}`),
        onTapGesture(onPress ?? openFile),
        accessibilityAddTraits(["isButton"]),
      ]}
    >
      <Picture file={file} />
      <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
        <Text
          numberOfLines={1}
          variant="detail"
          weight="medium"
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          {file.name}
        </Text>
        <Text
          numberOfLines={1}
          variant="caption"
          tone="secondary"
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          {facts}
        </Text>
        <Failure text={failed[file.id]} />
      </Column>
      <Icon name="chevron.right" size={card.chevron} color={theme.tertiary} />
    </Row>
  );
};

const Picture = ({ file }: { file: ReplyFile }) => {
  const pictured = picturedAs(file);

  if (pictured === "image") {
    return (
      <RNHostView matchContents>
        <Image
          source={uploadOf(file.id)}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          style={{
            width: picture.width,
            height: picture.height,
            borderRadius: radius.preview,
            backgroundColor: theme.pv,
          }}
        />
      </RNHostView>
    );
  }

  if (pictured === "glyph") {
    return (
      <Row
        alignment="center"
        spacing={0}
        modifiers={[
          frame({ width: picture.width, height: picture.height }),
          background(theme.pv),
          clipShape("roundedRectangle", radius.preview),
        ]}
      >
        <Icon name="shippingbox" size={picture.glyph} color={theme.secondary} />
      </Row>
    );
  }

  return (
    <Column
      alignment="start"
      spacing={page.gap}
      modifiers={[
        padding({ leading: page.x, trailing: page.x, top: page.y }),
        frame({ width: picture.width, height: picture.height, alignment: "topLeading" }),
        background(theme.paper),
        clipShape("roundedRectangle", radius.preview),
      ]}
    >
      {page.widths.map((width, i) => (
        <Capsule
          key={i}
          modifiers={[
            frame({ width, height: i === 0 ? page.bar : page.line }),
            foregroundStyle(i === 0 ? theme.paperHead : theme.paperLine),
          ]}
        />
      ))}
    </Column>
  );
};
