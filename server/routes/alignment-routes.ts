// Alignment items (views) and context items, once they exist.
import { z } from "zod";

import {
  deleteAlignmentItem,
  getAlignmentItemDetail,
  renameAlignmentItem,
} from "../data/alignment-items";
import { deleteContextItem, updateContextItem } from "../data/context-items";
import { getDb } from "../db";
import type { ApiApp } from "../hono-types";
import { readBody } from "../http";
import { nameSchema } from "../inputs";
import { contextFieldsSchema } from "./context-fields";

export function registerAlignmentRoutes(app: ApiApp) {
  app.get("/api/alignment-items/:itemId", async (context) => {
    const itemId = context.req.param("itemId");
    return context.json(await getAlignmentItemDetail(getDb(context.env), itemId));
  });

  app.patch("/api/alignment-items/:itemId", async (context) => {
    const { title } = await readBody(context, z.object({ title: nameSchema }));
    await renameAlignmentItem(getDb(context.env), context.req.param("itemId"), title);
    return context.json({ ok: true });
  });

  app.delete("/api/alignment-items/:itemId", async (context) => {
    await deleteAlignmentItem(context.env, context.req.param("itemId"));
    return context.json({ ok: true });
  });

  app.patch("/api/context-items/:contextItemId", async (context) => {
    const fields = await readBody(context, contextFieldsSchema);
    const contextItemId = context.req.param("contextItemId");
    await updateContextItem(getDb(context.env), contextItemId, fields);
    return context.json({ ok: true });
  });

  app.delete("/api/context-items/:contextItemId", async (context) => {
    await deleteContextItem(context.env, context.req.param("contextItemId"));
    return context.json({ ok: true });
  });
}
