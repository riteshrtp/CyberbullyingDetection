export const CATEGORIES = ["threat", "self_harm", "hate", "insult", "exclusion", "sexual", "profanity"] as const;

export type Category = (typeof CATEGORIES)[number];

export type Verdict = "allow" | "review" | "block";

/** One reason the text scored the way it did, tied to a span of the original text. */
export type Signal = {
  source: "rule" | "word" | "model";
  category: Category;
  /** 0–1: how much this signal alone suggests bullying. */
  weight: number;
  reason: string;
  start: number;
  end: number;
};

export type Thresholds = { review: number; block: number };

export type Analysis = {
  verdict: Verdict;
  score: number;
  category: Category | null;
  signals: Signal[];
  /** The author may be describing their own distress. Offer help; never punish. */
  offerSupport: boolean;
};

export type LexiconEntry = {
  term: string;
  category: Category;
  /** 1 = crude but common, 2 = insulting, 3 = slur or extreme abuse. */
  severity: 1 | 2 | 3;
  /** "allow" entries exempt a word or phrase from word matching. */
  kind: "flag" | "allow";
};

export const CATEGORY_LABELS: Record<Category, string> = {
  threat: "Threat",
  self_harm: "Encouraging self-harm",
  hate: "Hate",
  insult: "Insult",
  exclusion: "Exclusion",
  sexual: "Sexual",
  profanity: "Strong language",
};

export const DEFAULT_THRESHOLDS: Thresholds = { review: 0.5, block: 0.85 };
