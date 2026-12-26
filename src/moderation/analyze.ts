import { type ModelFile, type Probabilities, predict } from "./model";
import { canonicalize, type Token, tokenize } from "./normalize";
import { AFFECTION, KIND_PHRASES, OWN_DISTRESS, PLAYFUL, REPORTED_SPEECH, RULE_VOCABULARY, RULES } from "./rules";
import {
  type Analysis,
  CATEGORY_LABELS,
  type Category,
  DEFAULT_THRESHOLDS,
  type LexiconEntry,
  type Signal,
  type Thresholds,
} from "./types";

type Phrase = { entry: LexiconEntry; words: string[] };

export type CompiledLexicon = {
  vocabulary: ReadonlySet<string>;
  /** Phrases indexed by first word, longest first. */
  flags: Map<string, Phrase[]>;
  allows: Map<string, Phrase[]>;
  /** Single words that are crude rather than hurtful. */
  swearing: ReadonlySet<string>;
};

export function compileLexicon(entries: LexiconEntry[]): CompiledLexicon {
  const vocabulary = new Set<string>(RULE_VOCABULARY);
  const flags = new Map<string, Phrase[]>();
  const allows = new Map<string, Phrase[]>();
  for (const entry of entries) {
    const words = entry.term.toLowerCase().split(/\s+/).filter(Boolean);
    const first = words[0];
    if (!first) continue;
    if (entry.kind === "flag") for (const word of words) if (word.length > 2) vocabulary.add(word);
    const index = entry.kind === "flag" ? flags : allows;
    index.set(first, [...(index.get(first) ?? []), { entry, words }]);
  }
  for (const index of [flags, allows]) {
    for (const phrases of index.values()) phrases.sort((a, b) => b.words.length - a.words.length);
  }
  const swearing = new Set(
    entries.filter((e) => e.kind === "flag" && e.severity === 1).map((e) => e.term.toLowerCase()),
  );
  return { vocabulary, flags, allows, swearing };
}

/** Weight of a listed word when it is simply present, and when it is aimed at someone. */
const WORD_WEIGHT = {
  1: { present: 0.08, aimed: 0.2 },
  2: { present: 0.25, aimed: 0.6 },
  3: { present: 0.72, aimed: 0.9 },
} as const;

const SECOND_PERSON = new Set(["you", "your", "yourself", "@someone"]);
const NEARBY = 4;

/** The model alone can hold a post for a person to look at, but can never block one. */
const MODEL_CEILING = 0.8;
/** With nobody on the receiving end ("ugly sweater party"), it cannot even hold one. */
const MODEL_CEILING_NO_TARGET = 0.3;
const PERSON = /(?<![a-z])(?:you|your|yourself|he|him|his|she|her|they|them|@someone)(?![a-z])/;

type Word = { word: string; token: Token };

function matchAt(words: Word[], index: number, phrases: Map<string, Phrase[]>): Phrase | undefined {
  return phrases
    .get(words[index]?.word ?? "")
    ?.find((phrase) => phrase.words.every((word, offset) => words[index + offset]?.word === word));
}

function lexiconSignals(tokens: Token[], lexicon: CompiledLexicon) {
  const words: Word[] = tokens.flatMap((token) => token.text.split(" ").map((word) => ({ word, token })));
  const signals: Signal[] = [];
  const exempted = new Set<Token>();
  for (let i = 0; i < words.length; i++) {
    const exempt = matchAt(words, i, lexicon.allows);
    if (exempt) {
      for (const { token } of words.slice(i, i + exempt.words.length)) exempted.add(token);
      i += exempt.words.length - 1;
      continue;
    }
    const match = matchAt(words, i, lexicon.flags);
    if (!match) continue;
    const last = i + match.words.length - 1;
    const aimed = words.slice(Math.max(0, i - NEARBY), last + NEARBY + 1).some(({ word }) => SECOND_PERSON.has(word));
    const { severity, category } = match.entry;
    signals.push({
      source: "word",
      category,
      weight: WORD_WEIGHT[severity][aimed ? "aimed" : "present"],
      reason: severity === 1 ? "Strong language" : `${CATEGORY_LABELS[category]}: listed word`,
      start: words[i]?.token.start ?? 0,
      end: words[last]?.token.end ?? 0,
    });
    i = last;
  }
  return { signals, exempted };
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;

function ruleSignals(tokens: Token[]): Signal[] {
  const { text, toSource } = canonicalize(tokens);
  const kind = [...text.matchAll(KIND_PHRASES)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const signals: Signal[] = [];
  for (const rule of RULES) {
    for (const match of text.matchAll(rule.pattern)) {
      const range = { start: match.index, end: match.index + match[0].length };
      if (rule.category === "exclusion" && kind.some((k) => overlaps(k, range))) continue;
      const { start, end } = toSource(range.start, range.end);
      signals.push({ source: "rule", category: rule.category, weight: rule.weight, reason: rule.reason, start, end });
    }
  }
  return signals;
}

/** Combine independent evidence: several weak signals add up without ever passing 1. */
const combine = (weights: number[]) => 1 - weights.reduce((rest, weight) => rest * (1 - weight), 1);

/** Keep the strongest signal for each stretch of text, so one phrase is not counted twice. */
function strongestPerSpan(signals: Signal[]): Signal[] {
  const kept: Signal[] = [];
  for (const signal of [...signals].sort((a, b) => b.weight - a.weight)) {
    if (!kept.some((k) => overlaps(k, signal))) kept.push(signal);
  }
  return kept;
}

export function createAnalyzer(options: { lexicon: LexiconEntry[]; model: ModelFile | null; thresholds?: Thresholds }) {
  const lexicon = compileLexicon(options.lexicon);
  const thresholds = options.thresholds ?? DEFAULT_THRESHOLDS;

  /** `context` holds scores from the sentence model, when there is one. */
  function analyze(input: string, context?: Probabilities | null): Analysis {
    const tokens = tokenize(input, lexicon.vocabulary);
    const { text } = canonicalize(tokens);
    const listed = lexiconSignals(tokens, lexicon);
    const signals = strongestPerSpan([...ruleSignals(tokens), ...listed.signals]);

    // Hiding a hurtful word is a sign the author knew how it would land.
    for (const signal of signals) {
      if (signal.weight >= 0.25 && tokens.some((t) => t.disguised && overlaps(t, signal))) {
        signal.weight = Math.min(0.97, signal.weight + 0.1);
        signal.reason += " (disguised)";
      }
    }

    const reported = [...text.matchAll(REPORTED_SPEECH)].length > 0;
    const playful = PLAYFUL.test(text);
    const fond = AFFECTION.test(text);
    for (const signal of signals) {
      if (reported && (signal.category === "insult" || signal.category === "exclusion" || signal.source === "word")) {
        signal.weight *= signal.category === "hate" ? 0.75 : 0.35;
      }
      if (fond && signal.category === "insult") signal.weight *= 0.45;
      if (playful && signal.category === "threat") signal.weight = Math.min(signal.weight, 0.35);
    }

    if (options.model && tokens.length) {
      const builtIn = predict(
        options.model,
        tokens.filter((token) => !listed.exempted.has(token)),
      );
      const { influences } = builtIn;
      const probabilities = context ?? builtIn.probabilities;
      // The built-in model is squared: alone, it has to be about 70% sure before anything is held.
      const certainty = context ? context.toxic : probabilities.toxic ** 2;
      const damped = certainty * (playful ? 0.2 : reported || fond ? 0.35 : 1);
      const weight = Math.min(PERSON.test(text) ? MODEL_CEILING : MODEL_CEILING_NO_TARGET, damped);
      if (weight >= 0.25) {
        const span = influences[0] ?? { start: 0, end: input.length };
        const category: Category = probabilities.threat > 0.3 ? "threat" : probabilities.hate > 0.4 ? "hate" : "insult";
        signals.push({
          source: "model",
          category,
          weight,
          reason: "Reads like messages people reported as hurtful",
          start: span.start,
          end: span.end,
        });
      }
    }

    signals.sort((a, b) => b.weight - a.weight);
    const score = combine(signals.map((s) => s.weight));
    // Blocking needs evidence we can point to; the model only ever adds to it.
    const evidence = combine(signals.filter((s) => s.source !== "model").map((s) => s.weight));
    const verdict =
      score >= thresholds.block && evidence >= thresholds.review
        ? "block"
        : score >= thresholds.review
          ? "review"
          : "allow";
    return {
      verdict,
      score: Math.round(score * 1000) / 1000,
      category: verdict === "allow" ? null : (signals[0]?.category ?? null),
      signals: signals.map((s) => ({ ...s, weight: Math.round(s.weight * 1000) / 1000 })),
      offerSupport: OWN_DISTRESS.test(text),
    };
  }

  /** What the sentence model should read: disguises undone, exempt phrases and plain swearing removed. */
  function contextText(input: string): string {
    const tokens = tokenize(input, lexicon.vocabulary);
    const { exempted } = lexiconSignals(tokens, lexicon);
    return tokens
      .filter((token) => !exempted.has(token))
      .flatMap((token) => (token.mention ? "you" : token.text.split(" ")))
      .filter((word) => !lexicon.swearing.has(word))
      .join(" ");
  }

  return Object.assign(analyze, { contextText });
}

export type Analyzer = ReturnType<typeof createAnalyzer>;
