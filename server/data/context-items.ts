import { eq } from "drizzle-orm";

import type { ContextItem } from "../../shared/model";
import { getDb, type Db, type Env } from "../db";
import { AppError, notFound } from "../errors";
import { contextItems } from "../schema";
import { newId } from "../tokens";
import { getAssetOrThrow } from "./assets";
import { deleteImages, storeImage } from "./media";

type ContextRow = typeof contextItems.$inferSelect;
export type ContextFields = { title: string; note: string; url: string | null };

export function toContextItem(row: ContextRow): ContextItem {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    note: row.note,
    url: row.url,
    hasImage: row.mediaType !== null,
  };
}

export async function getContextItemOrThrow(db: Db, contextItemId: string) {
  const row = await db.select().from(contextItems).where(eq(contextItems.id, contextItemId)).get();
  if (!row) {
    throw notFound("Context item");
  }
  await getAssetOrThrow(db, row.assetId);
  return row;
}

/** A context item is an image, a link, or an image with the link it came from. */
export async function createContextItem(
  env: Env,
  assetId: string,
  fields: ContextFields,
  imageFile: File | null,
) {
  const db = getDb(env);
  await getAssetOrThrow(db, assetId);
  if (!imageFile && !fields.url) {
    throw new AppError(400, "Add an image or a link.");
  }

  const id = newId("context");
  let mediaType: string | null = null;
  let kind: ContextRow["kind"] = "link";
  if (imageFile) {
    const storedImage = await storeImage(env, id, imageFile);
    mediaType = storedImage.mediaType;
    kind = "image";
  }
  await db
    .insert(contextItems)
    .values({ id, assetId, kind, mediaType, ...fields, createdAt: new Date() });
  return { id };
}

export async function updateContextItem(db: Db, contextItemId: string, fields: ContextFields) {
  const row = await getContextItemOrThrow(db, contextItemId);
  if (row.kind === "link" && !fields.url) {
    throw new AppError(400, "A link needs its address.");
  }
  await db.update(contextItems).set(fields).where(eq(contextItems.id, contextItemId));
}

export async function deleteContextItem(env: Env, contextItemId: string) {
  const db = getDb(env);
  await getContextItemOrThrow(db, contextItemId);
  await db.delete(contextItems).where(eq(contextItems.id, contextItemId));
  await deleteImages(env, [contextItemId]);
}
