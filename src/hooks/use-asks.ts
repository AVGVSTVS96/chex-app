import { chex } from "@/chex";
import { keepDraft } from "@/hooks/use-draft";
import type { Ask, AskOption } from "@/live/asks";
import type { Picked } from "@/live/media";

export type Chosen = AskOption & { labels?: string[]; media?: Picked[] };

export const allOf = (ask: Ask, chosen: string[]): Chosen => {
  const labels = ask.options
    .map((option) => option.label)
    .filter((label) => chosen.includes(label));

  return { label: labels.join("; "), labels };
};

export const answerAsk = async (ask: Ask, option: Chosen) => {
  const sent = await chex.asks.answer(ask.id, option.labels ?? option.label, option.media);
  keepDraft(`ask:${ask.id}`, "");

  return sent;
};
