import { getAlignmentItemOrThrow } from "../data/alignment-items";
import { getContextItemOrThrow } from "../data/context-items";
// The original images, for the signed-in web app.
import { getDb } from "../db";
import { notFound } from "../errors";
import type { ApiApp } from "../hono-types";

export function registerMediaRoutes(app: ApiApp) {
  app.get("/api/media/:key", async (context) => {
    const key = context.req.param("key");
    const db = getDb(context.env);
    if (key.startsWith("item_")) await getAlignmentItemOrThrow(db, key);
    else await getContextItemOrThrow(db, key);
    const storedObject = await context.env.MEDIA.get(context.req.param("key"));
    if (!storedObject) {
      throw notFound("Image");
    }
    return new Response(storedObject.body, {
      headers: {
        "Content-Type": storedObject.httpMetadata?.contentType ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        // An id is only ever used for one image.
        "Cache-Control": "private, no-store",
      },
    });
  });
}
