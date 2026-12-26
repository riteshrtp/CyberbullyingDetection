import { extractFeatures } from "./features";
import type { Token } from "./normalize";

export const LABELS = ["toxic", "insult", "threat", "hate"] as const;
export type Label = (typeof LABELS)[number];

/** Logistic regression over TF-IDF word features, one set of weights per label. */
export type ModelFile = {
  version: string;
  trainedOn: string;
  bias: number[];
  /** feature → [idf, weight per label…] */
  features: Record<string, number[]>;
};

export type Probabilities = Record<Label, number>;

export type Prediction = {
  probabilities: Probabilities;
  /** Parts of the text that pushed the "toxic" score up the most. */
  influences: { start: number; end: number; contribution: number }[];
};

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function predict(model: ModelFile, tokens: Token[]): Prediction {
  const found = new Map<string, { count: number; start: number; end: number; row: number[] }>();
  for (const feature of extractFeatures(tokens)) {
    const seen = found.get(feature.name);
    if (seen) {
      seen.count++;
      continue;
    }
    const row = Object.hasOwn(model.features, feature.name) ? model.features[feature.name] : undefined;
    if (row) found.set(feature.name, { count: 1, start: feature.start, end: feature.end, row });
  }

  const entries = [...found.values()].map((f) => ({ ...f, value: (1 + Math.log(f.count)) * (f.row[0] ?? 0) }));
  const norm = Math.hypot(...entries.map((e) => e.value)) || 1;

  const probabilities = Object.fromEntries(
    LABELS.map((label, i) => {
      let sum = model.bias[i] ?? 0;
      for (const entry of entries) sum += (entry.value / norm) * (entry.row[i + 1] ?? 0);
      return [label, entries.length ? sigmoid(sum) : 0];
    }),
  ) as Probabilities;

  const influences = entries
    .map((e) => ({ start: e.start, end: e.end, contribution: (e.value / norm) * (e.row[1] ?? 0) }))
    .filter((e) => e.contribution > 0.5)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 3);

  return { probabilities, influences };
}
