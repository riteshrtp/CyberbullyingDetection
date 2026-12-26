/**
 * Trains the text model and reports how the whole pipeline does on held-out comments.
 *
 *   npm run model:train -- <folder with train.csv, test.csv, test_labels.csv>
 *
 * Data: Jigsaw Toxic Comment Classification Challenge (see docs/MODERATION.md).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compileLexicon, createAnalyzer } from "../src/moderation/analyze";
import { extractFeatures } from "../src/moderation/features";
import { DEFAULT_LEXICON } from "../src/moderation/lexicon";
import { LABELS, type ModelFile, predict, sigmoid } from "../src/moderation/model";
import { type Token, tokenize } from "../src/moderation/normalize";

const folder = process.argv[2];
if (!folder) {
  console.error("Usage: npm run model:train -- <dataset folder>");
  process.exit(1);
}

/** Settings tried on a validation split; the test set is only ever used for the final report. */
const GRID = [
  { epochs: 3, rate: 0.1, l2: 1e-5 },
  { epochs: 5, rate: 0.1, l2: 1e-4 },
  { epochs: 5, rate: 0.2, l2: 3e-4 },
  { epochs: 5, rate: 0.2, l2: 1e-3 },
  { epochs: 5, rate: 0.2, l2: 3e-3 },
];
type Settings = (typeof GRID)[number];
const MIN_DOCUMENTS = 8;
const MAX_DOCUMENT_SHARE = 0.5;
const KEEP_FEATURES = 24_000;
const CSV_LABELS = ["toxic", "insult", "threat", "identity_hate"];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

function readTable(file: string) {
  const [header = [], ...rows] = parseCsv(readFileSync(join(folder as string, file), "utf8"));
  return rows
    .filter((row) => row.length === header.length)
    .map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ""])));
}

/** Small seeded generator, so training is repeatable. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const vocabulary = compileLexicon(DEFAULT_LEXICON).vocabulary;
type Example = { text: string; tokens: Token[]; labels: number[] };
const toExample = (text: string, labels: Record<string, string>): Example => ({
  text,
  tokens: tokenize(text, vocabulary),
  labels: CSV_LABELS.map((label) => Number(labels[label])),
});

console.log("Reading data…");
const train = readTable("train.csv").map((row) => toExample(row.comment_text ?? "", row));
const testLabels = new Map(readTable("test_labels.csv").map((row) => [row.id, row]));
const test = readTable("test.csv").flatMap((row) => {
  const labels = testLabels.get(row.id);
  return labels && labels.toxic !== "-1" ? [toExample(row.comment_text ?? "", labels)] : [];
});
console.log(`${train.length} training comments, ${test.length} test comments`);

// Vocabulary and inverse document frequency
const counts = train.map(({ tokens }) => {
  const count = new Map<string, number>();
  for (const { name } of extractFeatures(tokens)) count.set(name, (count.get(name) ?? 0) + 1);
  return count;
});
const documents = new Map<string, number>();
for (const count of counts) for (const name of count.keys()) documents.set(name, (documents.get(name) ?? 0) + 1);
const names = [...documents]
  .filter(([, n]) => n >= MIN_DOCUMENTS && n <= train.length * MAX_DOCUMENT_SHARE)
  .map(([name]) => name);
const indexOf = new Map(names.map((name, i) => [name, i]));
const idf = Float64Array.from(names, (name) => Math.log(train.length / (documents.get(name) ?? 1)) + 1);
console.log(`${names.length} features`);

const vectors = counts.map((count) => {
  const ids: number[] = [];
  const values: number[] = [];
  for (const [name, n] of count) {
    const id = indexOf.get(name);
    if (id === undefined) continue;
    ids.push(id);
    values.push((1 + Math.log(n)) * (idf[id] ?? 0));
  }
  const norm = Math.hypot(...values) || 1;
  return { ids: Int32Array.from(ids), values: Float64Array.from(values, (v) => v / norm) };
});

const score = (w: Float64Array, bias: number, vector: (typeof vectors)[number]) => {
  let sum = bias;
  for (let k = 0; k < vector.ids.length; k++) {
    sum += (w[vector.ids[k] as number] as number) * (vector.values[k] as number);
  }
  return sum;
};

/** Logistic regression fitted with AdaGrad. */
function trainLabel(l: number, rows: number[], { epochs, rate, l2 }: Settings) {
  const w = new Float64Array(names.length);
  const squares = new Float64Array(names.length).fill(1e-6);
  let bias = 0;
  let biasSquares = 1e-6;
  const random = seeded(7 + l);
  const order = [...rows];
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j] as number, order[i] as number];
    }
    for (const n of order) {
      const vector = vectors[n];
      if (!vector) continue;
      const error = sigmoid(score(w, bias, vector)) - (train[n]?.labels[l] ?? 0);
      for (let k = 0; k < vector.ids.length; k++) {
        const id = vector.ids[k] as number;
        const gradient = error * (vector.values[k] as number) + l2 * (w[id] as number);
        squares[id] = (squares[id] as number) + gradient * gradient;
        w[id] = (w[id] as number) - (rate * gradient) / Math.sqrt(squares[id] as number);
      }
      biasSquares += error * error;
      bias -= (rate * error) / Math.sqrt(biasSquares);
    }
  }
  return { w, bias };
}

const everyRow = Array.from(train.keys());
const validation = everyRow.filter((n) => n % 10 === 0);
const fitting = everyRow.filter((n) => n % 10 !== 0);
console.log("\nChoosing settings (validation ROC AUC, toxic)");
const [best] = GRID.map((settings) => {
  const { w, bias } = trainLabel(0, fitting, settings);
  const value = auc(
    validation.map((n) => ({
      score: score(w, bias, vectors[n] as (typeof vectors)[number]),
      positive: train[n]?.labels[0] === 1,
    })),
  );
  console.log(`  ${JSON.stringify(settings)} ${value.toFixed(4)}`);
  return { settings, value };
}).sort((a, b) => b.value - a.value);
const fitted = LABELS.map((_, l) => trainLabel(l, everyRow, best?.settings as Settings));
const weights = fitted.map((f) => f.w);
const bias = fitted.map((f) => f.bias);

// Keep the features that matter most, so the file stays small enough to ship with the app.
const importance = names.map((_, i) => (idf[i] as number) * Math.max(...weights.map((w) => Math.abs(w[i] as number))));
const kept = Array.from(names.keys())
  .sort((a, b) => (importance[b] as number) - (importance[a] as number))
  .slice(0, KEEP_FEATURES);
const round = (x: number) => Math.round(x * 100) / 100;
const model: ModelFile = {
  version: "1",
  trainedOn: "Jigsaw Toxic Comment Classification Challenge",
  bias: bias.map(round),
  features: Object.fromEntries(
    kept.map((i) => [names[i] as string, [round(idf[i] as number), ...weights.map((w) => round(w[i] as number))]]),
  ),
};
writeFileSync(new URL("../src/moderation/model.json", import.meta.url), JSON.stringify(model));

// Evaluation on comments the model has never seen
function auc(scored: { score: number; positive: boolean }[]) {
  const sorted = [...scored].sort((a, b) => a.score - b.score);
  let rankSum = 0;
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j]?.score === sorted[i]?.score) j++;
    for (let k = i; k < j; k++) if (sorted[k]?.positive) rankSum += (i + j + 1) / 2;
    i = j;
  }
  const positives = scored.filter((s) => s.positive).length;
  return (rankSum - (positives * (positives + 1)) / 2) / (positives * (scored.length - positives));
}

const predictions = test.map(({ tokens }) => predict(model, tokens).probabilities);
console.log("\nModel only, ROC AUC on test comments");
LABELS.forEach((label, l) => {
  const value = auc(predictions.map((p, i) => ({ score: p[label], positive: test[i]?.labels[l] === 1 })));
  console.log(`  ${label.padEnd(8)} ${value.toFixed(4)}`);
});

const analyze = createAnalyzer({ lexicon: DEFAULT_LEXICON, model });
const results = test.map(({ text, labels }) => ({ ...analyze(text), labels }));
// "Harmful" is the part of the labels this product cares about: insults, threats and hate.
const harmful = (labels: number[]) => labels.slice(1).some((v) => v === 1);
const report = (name: string, flagged: (r: (typeof results)[number]) => boolean) => {
  const flaggedRows = results.filter(flagged);
  const positives = results.filter((r) => harmful(r.labels));
  const hits = flaggedRows.filter((r) => harmful(r.labels)).length;
  const clean = results.filter((r) => r.labels.every((v) => v === 0));
  const falseAlarms = clean.filter(flagged).length;
  const anyToxic = flaggedRows.filter((r) => r.labels.some((v) => v === 1)).length;
  console.log(
    `  ${name.padEnd(16)} catches ${((100 * hits) / positives.length).toFixed(1)}% of harmful; ` +
      `${((100 * anyToxic) / flaggedRows.length).toFixed(1)}% of flagged are labelled toxic; ` +
      `flags ${((100 * falseAlarms) / clean.length).toFixed(2)}% of clean`,
  );
};
console.log("\nWhole pipeline on test comments");
console.log(
  `  ROC AUC (harmful) ${auc(results.map((r) => ({ score: r.score, positive: harmful(r.labels) }))).toFixed(4)}`,
);
report("held or blocked", (r) => r.verdict !== "allow");
report("blocked", (r) => r.verdict === "block");
