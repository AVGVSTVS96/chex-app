import { Column } from "@expo/ui";
import { padding } from "@expo/ui/swift-ui/modifiers";

import { Chips, Pointer } from "@/components/chat/pointer";
import { AskCard } from "@/components/thread/ask-card";
import { Earlier } from "@/components/thread/conversation";
import { Said, Sending, Stamp, Swiped, askKey } from "@/components/thread/messages";
import type { HistoryControls } from "@/hooks/use-channels";
import type { Answer } from "@/live/chat";
import type { Line, Posted, PointerTarget } from "@/live/general";
import type { ReplyTarget } from "@/live/tasks";
import { metrics } from "@/ui/tokens";

export const Lines = ({
  lines,
  history,
  beside,
  onOpen,
  onAnswer,
  onReply,
  onDismiss,
  onRetry,
}: {
  lines: Line[];
  history: HistoryControls;
  beside: PointerTarget["id"] | null;
  onOpen: (id: PointerTarget["id"], ask?: string) => void;
  onAnswer: (ask: string, answer: Answer) => void;
  onReply: (quote: ReplyTarget) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Posted) => void;
}) => (
  <>
    {lines.map((line) => {
      if (line.kind === "earlier") {
        return <Earlier key={line.key} history={history} />;
      }

      if (line.kind === "stamp") {
        return <Stamp key={line.key} text={line.text} />;
      }

      if (line.kind === "ask") {
        const { ask, count, sent } = line;

        return (
          <Swiped
            key={askKey(line)}
            turn={line.turn}
            asked={line}
            onReply={onReply}
            onDismiss={onDismiss}
          >
            <AskCard
              ask={ask}
              {...(count && { count })}
              {...(sent && { sent })}
              onAnswer={(choices) => {
                onAnswer(ask.id, choices);
              }}
              onRetry={onRetry}
            />
          </Swiped>
        );
      }

      if (line.kind === "sending") {
        return (
          <Sending
            key={line.key}
            sent={line.sent}
            gutter={0}
            onRetry={() => {
              onRetry(line.sent);
            }}
          />
        );
      }

      const { linked, turn, text } = line;
      const [one] = linked;

      const open = (id: PointerTarget["id"]) => {
        onOpen(id, turn.task?.id === id ? turn.task.askId : undefined);
      };

      return (
        <Swiped key={line.key} turn={turn} gutter={0} onReply={onReply}>
          <Said turn={turn} text={text} variant="chat">
            {one && linked.length === 1 ? (
              <Pointer channel={one} lit={one.id === beside} onOpen={open} />
            ) : null}
            {linked.length > 1 ? (
              <Column
                alignment="start"
                spacing={0}
                modifiers={[padding({ bottom: metrics.chat.pointer.above })]}
              >
                <Chips channels={linked} onOpen={open} />
              </Column>
            ) : null}
          </Said>
        </Swiped>
      );
    })}
  </>
);
