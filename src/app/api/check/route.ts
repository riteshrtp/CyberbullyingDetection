import { z } from "zod";
import { getViewer } from "@/server/auth";
import { analyzeText } from "@/server/moderation";
import { clientAddress, withinLimit } from "@/server/rate-limit";

const Body = z.object({ text: z.string().max(2000) });

/** Reads a draft without storing it. Used by the composer and the demo on the home page. */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const allowed = viewer
    ? await withinLimit(`check:${viewer.id}`, 120, 60)
    : await withinLimit(`check-ip:${(await clientAddress()) ?? "everyone"}`, 300, 60);
  if (!allowed) return Response.json({ error: "Too many checks. Try again in a minute." }, { status: 429 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { text } with up to 2000 characters." }, { status: 400 });
  return Response.json(await analyzeText(parsed.data.text));
}
