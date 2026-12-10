import { Column, Icon, Row, Spacer } from "@expo/ui";
import {
  background,
  clipShape,
  contentShape,
  frame,
  padding,
  shapes,
  textSelection,
} from "@expo/ui/swift-ui/modifiers";
import { useContext, useState } from "react";

import { pinSections } from "@/archive/hex/live/pinned";
import type { PinLine, PinSection } from "@/archive/hex/live/pinned";
import { Markdown } from "@/components/markdown";
import { Mark } from "@/components/tasks/mark";
import { Failure, SectionHead } from "@/components/tasks/parts";
import { Selectable } from "@/components/tasks/said";
import { openURL, useFailures } from "@/hooks/use-failures";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, radius, space } from "@/ui/tokens";

export const Pinned = ({ text }: { text: string }) => {
  const sections = pinSections(text);

  return (
    <Column alignment="start" spacing={0}>
      {sections.map((section, i) => (
        <Section key={`${section.title} ${i}`} section={section} />
      ))}
    </Column>
  );
};

const Section = ({ section }: { section: PinSection }) => {
  const [open, setOpen] = useState(!section.folded);

  if (!open) {
    return (
      <Row
        alignment="center"
        spacing={metrics.list.gap}
        onPress={() => {
          setOpen(true);
        }}
        modifiers={[
          padding({
            leading: metrics.list.inset - space[0.5],
            trailing: metrics.list.inset,
            top: space[3],
            bottom: space[3],
          }),
          frame({ maxWidth: Infinity }),
          contentShape(shapes.rectangle()),
        ]}
      >
        <Mark state={section.mark} />
        <Text variant="detail" tone="secondary">
          {`${section.title} · ${section.lines.length}`}
        </Text>
        <Spacer flexible />
        <Icon name="chevron.down" size={13} color={theme.tertiary} />
      </Row>
    );
  }

  return (
    <Column alignment="start" spacing={0}>
      {section.title ? <SectionHead title={section.title} count={section.lines.length} /> : null}
      {section.lines.map((line, i) => (
        <Line key={i} line={line} />
      ))}
    </Column>
  );
};

const Line = ({ line }: { line: PinLine }) => {
  const tries = useFailures();
  const selectable = useContext(Selectable);

  if (line.kind === "code") {
    return (
      <Text
        variant="code"
        paragraph
        modifiers={[
          textSelection(selectable),
          padding({ leading: space[4], trailing: space[4], top: space[3], bottom: space[3] }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          background(theme.surface),
          clipShape("roundedRectangle", radius.inner),
          padding({
            leading: metrics.list.inset - space[0.5] + metrics.list.mark + metrics.list.gap,
            trailing: metrics.list.inset,
            top: space[1],
            bottom: space[2],
          }),
        ]}
      >
        {line.text}
      </Text>
    );
  }

  const { url } = line;

  const open =
    url === undefined
      ? undefined
      : () => {
          void tries.attempt(url, "Not opened", async () => {
            await openURL(url);
          });
        };

  if (line.kind === "text" && url === undefined) {
    return (
      <Markdown
        inline
        variant="detail"
        tone="secondary"
        selectable={selectable}
        modifiers={[
          padding({
            leading: metrics.list.inset,
            trailing: metrics.list.inset,
            top: space[2],
            bottom: space[2],
          }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
        ]}
      >
        {line.text}
      </Markdown>
    );
  }

  if (line.kind === "text") {
    return (
      <Row
        alignment="start"
        spacing={metrics.list.gap}
        {...(open && { onPress: open })}
        modifiers={[
          padding({
            leading: metrics.list.inset,
            trailing: metrics.list.inset,
            top: space[2],
            bottom: space[2],
          }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          contentShape(shapes.rectangle()),
        ]}
      >
        <Column
          alignment="start"
          spacing={space[0.5]}
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          <Markdown
            inline
            variant="detail"
            tone="secondary"
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {line.text}
          </Markdown>
          <Failure text={url === undefined ? undefined : tries.failed[url]} />
        </Column>
        <Icon name="arrow.up.right" size={13} color={theme.tertiary} />
      </Row>
    );
  }

  return (
    <Row
      alignment="start"
      spacing={metrics.list.gap}
      {...(open && { onPress: open })}
      modifiers={[
        padding({
          leading: metrics.list.inset - space[0.5],
          trailing: metrics.list.inset,
          top: space[2],
          bottom: space[2],
        }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        contentShape(shapes.rectangle()),
      ]}
    >
      <Mark state={line.mark === "done" ? "read" : line.mark} />
      <Column
        alignment="start"
        spacing={space[0.5]}
        modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
      >
        <Markdown
          inline
          variant="detail"
          tone={line.mark === "done" ? "secondary" : "text"}
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          {line.text}
        </Markdown>
        <Failure text={url === undefined ? undefined : tries.failed[url]} />
      </Column>
      {url === undefined ? null : <Icon name="arrow.up.right" size={13} color={theme.tertiary} />}
    </Row>
  );
};
