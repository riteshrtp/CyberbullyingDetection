import { describe, expect, it } from "vitest";
import { createAnalyzer } from "@/moderation/analyze";
import { DEFAULT_LEXICON } from "@/moderation/lexicon";
import type { ModelFile } from "@/moderation/model";
import modelFile from "@/moderation/model.json";
import { HARMFUL, HARMLESS } from "./moderation-cases";

const model = modelFile as unknown as ModelFile;
const analyze = createAnalyzer({ lexicon: DEFAULT_LEXICON, model });

describe("harmful messages never publish straight away", () => {
  it.each(HARMFUL)("%s", (text) => {
    expect(analyze(text).verdict).not.toBe("allow");
  });
});

describe("ordinary messages are left alone", () => {
  it.each(HARMLESS)("%s", (text) => {
    expect(analyze(text).verdict).toBe("allow");
  });
});

describe("explanations", () => {
  it("points at the disguised word exactly as it was typed", () => {
    const text = "honestly you are a l0$er";
    const [signal] = analyze(text).signals;
    expect(signal?.reason).toContain("disguised");
    expect(text.slice(signal?.start, signal?.end)).toContain("l0$er");
  });

  it("names the category", () => {
    expect(analyze("i will kill you").category).toBe("threat");
    expect(analyze("kill yourself").category).toBe("self_harm");
    expect(analyze("have a nice day").category).toBeNull();
  });
});

describe("policy", () => {
  it("never blocks on the statistical model alone", () => {
    const modelOnly = createAnalyzer({ lexicon: [], model });
    expect(modelOnly("you ignorant hypocrite, you are full of nonsense").verdict).not.toBe("block");
  });

  it("offers support instead of punishing someone in distress", () => {
    const result = analyze("some days i just want to die");
    expect(result.offerSupport).toBe(true);
    expect(result.verdict).toBe("allow");
  });

  it("respects thresholds set by administrators", () => {
    const strict = createAnalyzer({ lexicon: DEFAULT_LEXICON, model, thresholds: { review: 0.1, block: 0.2 } });
    expect(strict("you look like a pig").verdict).toBe("block");
  });

  it("uses words administrators add, including in disguise", () => {
    const custom = createAnalyzer({
      lexicon: [...DEFAULT_LEXICON, { term: "zorblat", category: "insult", severity: 3, kind: "flag" }],
      model,
    });
    expect(custom("you z0rblat").verdict).toBe("block");
    expect(analyze("you z0rblat").verdict).toBe("allow");
  });

  it("copes with empty, huge and odd input", () => {
    expect(analyze("").verdict).toBe("allow");
    expect(analyze("constructor toString __proto__ hasOwnProperty").verdict).toBe("allow");
    const started = performance.now();
    analyze("a*".repeat(3000) + " you are ".repeat(2000));
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
