// Where an agent's `curl` sends an image file. No session and no token: the address is the permission.
import { z } from "zod";

import { createAlignmentItem } from "../data/alignment-items";
import { createContextItem } from "../data/context-items";
import { findUploadLinkOrThrow } from "../data/upload-links";
import { getDb } from "../db";
import { AppError } from "../errors";
import type { ApiApp } from "../hono-types";
import { readUpload } from "../http";
import { nameSchema, noteSchema, parseInput } from "../inputs";

const uploadSchema = z.object({
  kind: z.enum(["view", "context"]),
  title: nameSchema,
  note: noteSchema.default(""),
});

export function registerUploadRoutes(app: ApiApp) {
  app.post("/api/upload/:token", async (context) => {
    // Checked before the body is read, so a stranger can't make the app take in a large file.
    const db = getDb(context.env);
    const uploadLink = await findUploadLinkOrThrow(db, context.req.param("token"));
    context.env = { ...context.env, ownerId: uploadLink.ownerId! };
    const { textFields, file } = await readUpload(context);
    if (!file) {
      throw new AppError(400, 'Send the image as -F file=@"/path/to/image.png".');
    }
    const { kind, title, note } = parseInput(uploadSchema, textFields);

    if (kind === "view") {
      const view = await createAlignmentItem(context.env, uploadLink.assetId, title, file);
      return context.json({ alignment_item_id: view.id });
    }
    const fields = { title, note, url: null };
    const contextItem = await createContextItem(context.env, uploadLink.assetId, fields, file);
    return context.json({ context_item_id: contextItem.id });
  });
}
