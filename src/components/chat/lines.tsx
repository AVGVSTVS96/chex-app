import { Column } from "@expo/ui";
import { padding } from "@expo/ui/swift-ui/modifiers";

import { Chips, Pointer } from "@/components/chat/pointer";
import { Earlier } from "@/components/thread/conversation";
import { Asked, Said, Sending, Stamp, Swiped, askKey } from "@/components/thread/messages";
import type { HistoryControls } from "@/hooks/use-channels";
import type { Answer } from "@/live/chat";
import type { Line, Posted, PointerTarget } from "@/live/general";
import type { ReplyTarget } from "@/live/tasks";
import { needsAnswer } from "@/live/thread";
import type { RevealQuestion } from "@/live/thread";
import { metrics } from "@/ui/tokens";

export const Lines = ({
  lines,
  question,
  history,
  beside,
  onOpen,
  onAnswer,
  onReply,
  onDismiss,
  onRetry,
}: {
  lines: Line[];
  question: RevealQuestion | undefined;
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
        return (
          <Asked
            key={askKey(line)}
            asked={line}
            gutter={0}
            reveal={line.ask.id === question?.ask && needsAnswer(line) ? question.visit : undefined}
            onAnswer={onAnswer}
            onReply={onReply}
            onDismiss={onDismiss}
            onRetry={onRetry}
          />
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
