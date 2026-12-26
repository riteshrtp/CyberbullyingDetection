import { getViewer } from "@/server/auth";
import { readImage } from "@/server/media";

export async function GET(_: Request, { params }: RouteContext<"/media/[id]">) {
  const viewer = await getViewer();
  const { id } = await params;
  const image = viewer && /^[0-9a-f-]{36}$/.test(id) ? await readImage(viewer, id) : null;
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      // Short and private: who may see a photo can change.
      "Cache-Control": "private, max-age=300",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
