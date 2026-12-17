import { asc, eq } from "drizzle-orm";

import type { AlignmentItemDetail, Annotation } from "../../shared/model";
import { getDb, type Db, type Env } from "../db";
import { notFound } from "../errors";
import { alignmentItems, annotations, assets, projects } from "../schema";
import { newId } from "../tokens";
import { getAssetOrThrow } from "./assets";
import { deleteImages, storeImage } from "./media";

export type AnnotationRow = typeof annotations.$inferSelect;

export function toAnnotation(row: AnnotationRow): Annotation {
  return {
    id: row.id,
    number: row.number,
    box: { x: row.boxX, y: row.boxY, width: row.boxWidth, height: row.boxHeight },
    statement: row.statement,
    status: row.status,
    createdBy: row.createdBy,
  };
}

export async function getAlignmentItemOrThrow(db: Db, itemId: string) {
  const item = await db.select().from(alignmentItems).where(eq(alignmentItems.id, itemId)).get();
  if (!item) {
    throw notFound("Alignment item");
  }
  await getAssetOrThrow(db, item.assetId);
  return item;
}

export async function createAlignmentItem(env: Env, assetId: string, title: string, file: File) {
  const db = getDb(env);
  await getAssetOrThrow(db, assetId);
  const id = newId("item");
  const storedImage = await storeImage(env, id, file);
  await db
    .insert(alignmentItems)
    .values({ id, assetId, title, ...storedImage, createdAt: new Date() });
  return { id };
}

export async function renameAlignmentItem(db: Db, itemId: string, title: string) {
  await getAlignmentItemOrThrow(db, itemId);
  await db.update(alignmentItems).set({ title }).where(eq(alignmentItems.id, itemId));
}

export async function deleteAlignmentItem(env: Env, itemId: string) {
  const db = getDb(env);
  await getAlignmentItemOrThrow(db, itemId);
  await db.delete(alignmentItems).where(eq(alignmentItems.id, itemId));
  await deleteImages(env, [itemId]);
}

export async function getAlignmentItemDetail(db: Db, itemId: string): Promise<AlignmentItemDetail> {
  await getAlignmentItemOrThrow(db, itemId);
  const found = await db
    .select({ item: alignmentItems, asset: assets, project: projects })
    .from(alignmentItems)
    .innerJoin(assets, eq(alignmentItems.assetId, assets.id))
    .innerJoin(projects, eq(assets.projectId, projects.id))
    .where(eq(alignmentItems.id, itemId))
    .get();
  if (!found) {
    throw notFound("Alignment item");
  }

  const annotationRows = await db
    .select()
    .from(annotations)
    .where(eq(annotations.alignmentItemId, itemId))
    .orderBy(asc(annotations.number))
    .all();

  return {
    id: found.item.id,
    title: found.item.title,
    width: found.item.width,
    height: found.item.height,
    asset: { id: found.asset.id, name: found.asset.name },
    project: { id: found.project.id, name: found.project.name },
    annotations: annotationRows.map(toAnnotation),
  };
}
