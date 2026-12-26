import { mkdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { and, eq, or } from "drizzle-orm";
import sharp from "sharp";
import { isModerator, type Viewer } from "./auth";
import { cases, db, media, posts } from "./db";
import { env } from "./env";
import { UserError } from "./errors";
import { visibleTo } from "./visibility";

const MAX_BYTES = 8 * 1024 * 1024;
const FORMATS = new Set(["jpeg", "png", "webp", "gif", "heif", "avif"]);
const folder = () => resolve(/* turbopackIgnore: true */ env.UPLOAD_DIR);
const pathOf = (id: string) => join(folder(), `${id}.webp`);

/**
 * Re-encodes the upload. That proves it is an image, caps its size and strips metadata such
 * as the GPS position phones embed in photos.
 */
export async function saveImage(ownerId: string, file: File, kind: "avatar" | "photo") {
  if (file.size > MAX_BYTES) throw new UserError("That photo is over 8 MB. Choose a smaller one.");
  const input = Buffer.from(await file.arrayBuffer());
  const id = crypto.randomUUID();
  await mkdir(folder(), { recursive: true });
  try {
    const image = sharp(input, { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!FORMATS.has(format ?? "")) throw new Error("Unsupported format");
    const upright = image.rotate();
    const sized =
      kind === "avatar"
        ? upright.resize(320, 320, { fit: "cover" })
        : upright.resize(1600, 1600, { fit: "inside", withoutEnlargement: true });
    const { width, height } = await sized.webp({ quality: 82 }).toFile(pathOf(id));
    await db.insert(media).values({ id, ownerId, kind, width, height });
    return id;
  } catch {
    await rm(pathOf(id), { force: true });
    throw new UserError("That file could not be read as a photo. Try a JPEG, PNG or WebP.");
  }
}

export async function deleteImage(id: string) {
  await db.delete(media).where(eq(media.id, id));
  await rm(pathOf(id), { force: true });
}

/** Photos follow the audience of the post they are in. */
export async function readImage(viewer: Viewer, id: string): Promise<Buffer | null> {
  const item = await db.query.media.findFirst({ where: eq(media.id, id) });
  if (!item) return null;
  if (item.kind === "photo" && item.ownerId !== viewer.id) {
    const [post] = await db
      .select({ id: posts.id })
      .from(posts)
      .where(
        and(
          eq(posts.mediaId, id),
          or(visibleTo(viewer.id), and(eq(posts.wallOwnerId, viewer.id), eq(posts.status, "asking"))),
        ),
      )
      .limit(1);
    const inQueue = !post && isModerator(viewer) && (await db.query.cases.findFirst({ where: eq(cases.mediaId, id) }));
    if (!post && !inQueue) return null;
  }
  return readFile(pathOf(id)).catch(() => null);
}
