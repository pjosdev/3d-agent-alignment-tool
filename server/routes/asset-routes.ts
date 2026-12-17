import { z } from "zod";

import { createAlignmentItem } from "../data/alignment-items";
import { deleteAsset, getAssetDetail, linkChild, renameAsset, unlinkChild } from "../data/assets";
import { createContextItem } from "../data/context-items";
import { getDb } from "../db";
import { AppError } from "../errors";
import type { ApiApp } from "../hono-types";
import { readBody, readUpload } from "../http";
import { nameSchema, parseInput } from "../inputs";
import { contextFieldsSchema } from "./context-fields";

export function registerAssetRoutes(app: ApiApp) {
  app.get("/api/assets/:assetId", async (context) => {
    const assetId = context.req.param("assetId");
    return context.json(await getAssetDetail(getDb(context.env), assetId));
  });

  app.patch("/api/assets/:assetId", async (context) => {
    const { name } = await readBody(context, z.object({ name: nameSchema }));
    await renameAsset(getDb(context.env), context.req.param("assetId"), name);
    return context.json({ ok: true });
  });

  app.delete("/api/assets/:assetId", async (context) => {
    await deleteAsset(context.env, context.req.param("assetId"));
    return context.json({ ok: true });
  });

  app.post("/api/assets/:assetId/children", async (context) => {
    const { childId } = await readBody(context, z.object({ childId: z.string() }));
    await linkChild(getDb(context.env), context.req.param("assetId"), childId);
    return context.json({ ok: true });
  });

  app.delete("/api/assets/:assetId/children/:childId", async (context) => {
    const { assetId, childId } = context.req.param();
    await unlinkChild(getDb(context.env), assetId, childId);
    return context.json({ ok: true });
  });

  app.post("/api/assets/:assetId/alignment-items", async (context) => {
    const { textFields, file } = await readUpload(context);
    if (!file) {
      throw new AppError(400, "Add an image.");
    }
    const title = parseInput(nameSchema, textFields.title);
    const assetId = context.req.param("assetId");
    return context.json(await createAlignmentItem(context.env, assetId, title, file));
  });

  app.post("/api/assets/:assetId/context-items", async (context) => {
    const { textFields, file } = await readUpload(context);
    const fields = parseInput(contextFieldsSchema, textFields);
    const assetId = context.req.param("assetId");
    return context.json(await createContextItem(context.env, assetId, fields, file));
  });
}
