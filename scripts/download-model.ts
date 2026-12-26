/** Fetches the context model (about 110 MB) and checks it is exactly the file this project was tested with. */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SOURCE = "https://huggingface.co/Xenova/toxic-bert/resolve/65cbc2607cb7fad64f98d1e8a5a3d1f8577895fd";
const FILES = [
  { name: "vocab.txt", path: "vocab.txt", sha256: "07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3" },
  {
    name: "model_quantized.onnx",
    path: "onnx/model_quantized.onnx",
    sha256: "620012c9bed13e3c58b9c959d160d955ff033a1a27528212b9da5b0aa4ac3f73",
  },
];

const folder = join(process.env.MODEL_DIR || ".data/models", "toxic-bert");
const hash = (data: Buffer) => createHash("sha256").update(data).digest("hex");
await mkdir(folder, { recursive: true });

for (const file of FILES) {
  const target = join(folder, file.name);
  const existing = await readFile(target).catch(() => null);
  if (existing && hash(existing) === file.sha256) {
    console.log(`${file.name} is already here`);
    continue;
  }
  console.log(`Downloading ${file.name}…`);
  const response = await fetch(`${SOURCE}/${file.path}`);
  if (!response.ok) throw new Error(`${file.name}: the server answered ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== file.sha256) throw new Error(`${file.name}: the checksum does not match, so it was not saved`);
  await writeFile(`${target}.part`, data);
  await rename(`${target}.part`, target);
}
console.log("Context model is ready.");
