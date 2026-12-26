import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Every test file gets its own empty database and upload folder.
const folder = mkdtempSync(join(tmpdir(), "kindred-test-"));
process.env.DATABASE_URL = `file:${join(folder, "test.db")}`;
process.env.UPLOAD_DIR = join(folder, "uploads");
// The large context model is optional, so tests cover the engine that is always there.
process.env.MODEL_DIR = join(folder, "no-models");
