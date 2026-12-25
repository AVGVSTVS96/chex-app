import * as z from "zod/mini";

export const Agent = z.object({ harness: z.string(), model: z.string(), effort: z.string() });

export type Agent = z.infer<typeof Agent>;

const Model = z.object({
  harness: z.string(),
  model: z.string(),
  name: z.string(),
  efforts: z.array(z.string()),
});

export type Model = z.infer<typeof Model>;

export const Models = z.object({ models: z.array(Model) });

export const sameAgent = (a: Agent, b: Agent) =>
  a.harness === b.harness && a.model === b.model && a.effort === b.effort;

// WHY: efforts run from low to high, and a model may stop short of the one in use.
export const switchTo = ({ harness, model, efforts }: Model, { effort }: Agent): Agent => ({
  harness,
  model,
  effort: efforts.includes(effort) ? effort : (efforts.at(-1) ?? effort),
});

export const effortName = (effort: string) =>
  effort === "xhigh" ? "Extra high" : effort.slice(0, 1).toUpperCase() + effort.slice(1);

// WHY: "GPT-6.3 Astra" and "Opus 5.6" go by "Astra" and "Opus" where there's only room for a word.
export const familyOf = (name: string) =>
  name.split(" ").findLast((word) => !/\d/u.test(word)) ?? name;
