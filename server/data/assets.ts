import { and, asc, eq } from "drizzle-orm";

import type { AssetDetail } from "../../shared/model";
import { getDb, type Db, type Env } from "../db";
import { AppError, notFound } from "../errors";
import { alignmentItems, assetLinks, assets, contextItems } from "../schema";
import { newId } from "../tokens";
import { toContextItem } from "./context-items";
import { countByProject, noCounts } from "./counts";
import { deleteImages } from "./media";
import { getProjectOrThrow } from "./projects";

export async function getAssetOrThrow(db: Db, assetId: string) {
  const asset = await db.select().from(assets).where(eq(assets.id, assetId)).get();
  if (!asset) {
    throw notFound("Asset");
  }
  await getProjectOrThrow(db, asset.projectId);
  return asset;
}

export async function createAsset(
  db: Db,
  projectId: string,
  name: string,
  parentIds: string[] = [],
) {
  await getProjectOrThrow(db, projectId);
  const uniqueParentIds = [...new Set(parentIds)];
  for (const parentId of uniqueParentIds) {
    const parent = await getAssetOrThrow(db, parentId);
    if (parent.projectId !== projectId) {
      throw new AppError(400, "A parent has to be in the same project.");
    }
  }

  const id = newId("asset");
  await db.insert(assets).values({ id, projectId, name, createdAt: new Date() });
  for (const parentId of uniqueParentIds) {
    await db.insert(assetLinks).values({ parentId, childId: id });
  }
  return { id, name };
}

export async function renameAsset(db: Db, assetId: string, name: string) {
  await getAssetOrThrow(db, assetId);
  await db.update(assets).set({ name }).where(eq(assets.id, assetId));
}

export async function deleteAsset(env: Env, assetId: string) {
  const db = getDb(env);
  await getAssetOrThrow(db, assetId);

  const itemRows = await db
    .select({ id: alignmentItems.id })
    .from(alignmentItems)
    .where(eq(alignmentItems.assetId, assetId))
    .all();
  const contextRows = await db
    .select({ id: contextItems.id })
    .from(contextItems)
    .where(eq(contextItems.assetId, assetId))
    .all();

  await db.delete(assets).where(eq(assets.id, assetId));
  await deleteImages(
    env,
    [...itemRows, ...contextRows].map((row) => row.id),
  );
}

/** Would `childId` be at or above `parentId`? Then linking them would make a loop. */
async function wouldMakeLoop(db: Db, projectId: string, parentId: string, childId: string) {
  const links = await db
    .select({ parentId: assetLinks.parentId, childId: assetLinks.childId })
    .from(assetLinks)
    .innerJoin(assets, eq(assetLinks.parentId, assets.id))
    .where(eq(assets.projectId, projectId))
    .all();

  const idsToVisit = [childId];
  const visitedIds = new Set<string>();
  while (idsToVisit.length > 0) {
    const currentId = idsToVisit.pop() as string;
    if (currentId === parentId) {
      return true;
    }
    if (visitedIds.has(currentId)) {
      continue;
    }
    visitedIds.add(currentId);
    for (const link of links) {
      if (link.parentId === currentId) {
        idsToVisit.push(link.childId);
      }
    }
  }
  return false;
}

export async function linkChild(db: Db, parentId: string, childId: string) {
  const parent = await getAssetOrThrow(db, parentId);
  const child = await getAssetOrThrow(db, childId);
  if (parent.projectId !== child.projectId) {
    throw new AppError(400, "A child has to be in the same project.");
  }
  if (await wouldMakeLoop(db, parent.projectId, parentId, childId)) {
    throw new AppError(400, `${child.name} is already above ${parent.name}: that would be a loop.`);
  }
  await db.insert(assetLinks).values({ parentId, childId }).onConflictDoNothing();
}

export async function unlinkChild(db: Db, parentId: string, childId: string) {
  await getAssetOrThrow(db, parentId);
  await db
    .delete(assetLinks)
    .where(and(eq(assetLinks.parentId, parentId), eq(assetLinks.childId, childId)));
}

export async function getAssetDetail(db: Db, assetId: string): Promise<AssetDetail> {
  const asset = await getAssetOrThrow(db, assetId);
  const project = await getProjectOrThrow(db, asset.projectId);

  const linkedColumns = { id: assets.id, name: assets.name };
  const parentRows = await db
    .select(linkedColumns)
    .from(assetLinks)
    .innerJoin(assets, eq(assetLinks.parentId, assets.id))
    .where(eq(assetLinks.childId, assetId))
    .orderBy(asc(assets.name))
    .all();
  const childRows = await db
    .select(linkedColumns)
    .from(assetLinks)
    .innerJoin(assets, eq(assetLinks.childId, assets.id))
    .where(eq(assetLinks.parentId, assetId))
    .orderBy(asc(assets.name))
    .all();
  const itemRows = await db
    .select()
    .from(alignmentItems)
    .where(eq(alignmentItems.assetId, assetId))
    .orderBy(asc(alignmentItems.createdAt), asc(alignmentItems.title))
    .all();
  const contextRows = await db
    .select()
    .from(contextItems)
    .where(eq(contextItems.assetId, assetId))
    .orderBy(asc(contextItems.createdAt), asc(contextItems.title))
    .all();
  const { countsByAssetId, countsByItemId } = await countByProject(db, asset.projectId);

  return {
    id: asset.id,
    name: asset.name,
    project: { id: project.id, name: project.name },
    parents: parentRows,
    children: childRows.map((child) => ({
      ...child,
      counts: countsByAssetId.get(child.id) ?? noCounts(),
    })),
    alignmentItems: itemRows.map((item) => ({
      id: item.id,
      title: item.title,
      width: item.width,
      height: item.height,
      counts: countsByItemId.get(item.id) ?? noCounts(),
    })),
    contextItems: contextRows.map(toContextItem),
  };
}
