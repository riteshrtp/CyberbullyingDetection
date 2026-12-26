import { access, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { InferenceSession } from "onnxruntime-node";
import type { Probabilities } from "../moderation/model";
import { sigmoid } from "../moderation/model";
import { createWordpiece } from "../moderation/wordpiece";
import { env } from "./env";

/**
 * A small BERT classifier that reads whole sentences. It runs inside this process, so
 * messages never leave the server. Fetch it with `npm run model:download`; without it the
 * engine falls back to the lighter model that ships with the code.
 */
type ContextModel = (text: string) => Promise<Probabilities>;

/** Order of the model's outputs. */
const OUTPUTS = ["toxic", "severe_toxic", "obscene", "threat", "insult", "identity_hate"];

async function load(): Promise<ContextModel | null> {
  const folder = resolve(/* turbopackIgnore: true */ env.MODEL_DIR, "toxic-bert");
  const file = join(folder, "model_quantized.onnx");
  try {
    await access(file);
  } catch {
    console.warn("Context model not found, using the built-in one. Run `npm run model:download` for better results.");
    return null;
  }
  try {
    const { InferenceSession, Tensor } = await import("onnxruntime-node");
    const [session, vocabulary] = await Promise.all([
      InferenceSession.create(file, { intraOpNumThreads: 2, interOpNumThreads: 1 }) as Promise<InferenceSession>,
      readFile(join(folder, "vocab.txt"), "utf8"),
    ]);
    const encode = createWordpiece(vocabulary.trimEnd().split(/\r?\n/));

    return async (text) => {
      const ids = encode(text);
      const tensor = (fill: (id: number) => number) =>
        new Tensor(
          "int64",
          BigInt64Array.from(ids, (id) => BigInt(fill(id))),
          [1, ids.length],
        );
      const { logits } = await session.run({
        input_ids: tensor((id) => id),
        attention_mask: tensor(() => 1),
        token_type_ids: tensor(() => 0),
      });
      const values = logits?.data as Float32Array;
      const of = (name: string) => sigmoid(values[OUTPUTS.indexOf(name)] ?? Number.NEGATIVE_INFINITY);
      return { toxic: of("toxic"), insult: of("insult"), threat: of("threat"), hate: of("identity_hate") };
    };
  } catch (error) {
    console.error("Context model could not be loaded, using the built-in one.", error);
    return null;
  }
}

const store = globalThis as { kindredContextModel?: Promise<ContextModel | null> };

export async function scoreInContext(text: string): Promise<Probabilities | null> {
  store.kindredContextModel ??= load();
  const model = await store.kindredContextModel;
  if (!model || !text.trim()) return null;
  try {
    return await model(text);
  } catch (error) {
    console.error("Context model failed on one message, using the built-in one.", error);
    return null;
  }
}
