import * as z from "zod/mini";

export const Agent = z.object({ harness: z.string(), model: z.string(), effort: z.string() });

export type Agent = z.infer<typeof Agent>;

const Model = z.object({ harness: z.string(), model: z.string(), name: z.string() });

type Model = z.infer<typeof Model>;

export const Models = z.object({ models: z.array(Model), efforts: z.array(z.string()) });

export type Models = z.infer<typeof Models>;

export const sameAgent = (a: Agent | undefined, b: Agent | undefined) =>
  a?.harness === b?.harness && a?.model === b?.model && a?.effort === b?.effort;

const capital = (word: string) => word.slice(0, 1).toUpperCase() + word.slice(1);

export const modelsByHarness = (models: Model[]) =>
  [...new Set(models.map(({ harness }) => harness))].map((harness) => ({
    name: capital(harness),
    models: models.filter((model) => model.harness === harness),
  }));

export const effortName = (effort: string) => (effort === "xhigh" ? "Extra high" : capital(effort));

export const familyOf = (name: string) => name.split(" ").find((word) => !/\d/u.test(word)) ?? name;
