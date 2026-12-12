import { Column, Row, ScrollView } from "@expo/ui";
import { Button } from "@expo/ui/swift-ui";
import { buttonStyle, controlSize, disabled, frame, padding } from "@expo/ui/swift-ui/modifiers";

import { Failure } from "@/components/tasks/parts";
import { ThreadHeader } from "@/components/thread/thread-header";
import { openDrawer } from "@/hooks/use-drawer";
import { openChannel } from "@/hooks/use-sidebar";
import { useUnstartedTask } from "@/hooks/use-tasks";
import { workSign } from "@/live/task-list";
import type { Work } from "@/live/work";
import { Text } from "@/ui/text";
import { gutters, space } from "@/ui/tokens";

// WHY: A suggestion has a brief and a drawer but no conversation until it starts.
export const UnstartedTask = ({ task, foot }: { task: Work; foot: number }) => {
  const { pending, failed, start, dismiss } = useUnstartedTask(task);
  const closed = workSign(task) === "done";
  const { channelId } = task;

  return (
    <Column
      alignment="start"
      spacing={space[5]}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      <ThreadHeader
        channel={task}
        onDrawer={() => {
          openDrawer(task.id);
        }}
      />
      <ScrollView showsIndicators={false}>
        <Column
          alignment="start"
          spacing={space[4]}
          modifiers={[
            padding({ leading: gutters.thread, trailing: gutters.thread, bottom: foot }),
            frame({ maxWidth: Infinity, alignment: "leading" }),
          ]}
        >
          <Text variant="heading">{task.subject}</Text>
          {task.description !== null && task.description !== "" ? (
            <Text paragraph>{task.description}</Text>
          ) : null}
          {channelId ? (
            <Button
              testID="task-channel"
              label="View conversation"
              onPress={() => {
                openChannel(channelId);
              }}
              modifiers={[buttonStyle("plain")]}
            />
          ) : null}
          {task.steps.map(({ title }, index) => (
            <Text key={index} tone="secondary">{`${index + 1}. ${title}`}</Text>
          ))}
          <Row alignment="center" spacing={space[3]} modifiers={[disabled(pending)]}>
            <Button
              testID="task-start"
              label={closed ? "Reopen" : "Start task"}
              onPress={() => {
                void start();
              }}
              modifiers={[buttonStyle("glass"), controlSize("large")]}
            />
            {closed ? null : (
              <Button
                testID="task-dismiss"
                label="Dismiss"
                onPress={() => {
                  void dismiss();
                }}
                modifiers={[buttonStyle("plain")]}
              />
            )}
          </Row>
          <Failure text={failed} />
        </Column>
      </ScrollView>
    </Column>
  );
};
