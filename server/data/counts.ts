// How many annotations are open, agreed and rejected.
import { and, count, eq, type SQL } from "drizzle-orm";

import type { StatusCounts } from "../../shared/model";
import type { Db } from "../db";
import { alignmentItems, annotations, assets, contextItems } from "../schema";

export function noCounts(): StatusCounts {
  return { open: 0, agreed: 0, rejected: 0 };
}

/** Counts per asset and per alignment item, for the annotations matching `where`. */
async function countAnnotations(db: Db, where: SQL | undefined) {
  const countRows = await db
    .select({
      assetId: alignmentItems.assetId,
      itemId: alignmentItems.id,
      status: annotations.status,
      total: count(),
    })
    .from(annotations)
    .innerJoin(alignmentItems, eq(annotations.alignmentItemId, alignmentItems.id))
    .innerJoin(assets, eq(alignmentItems.assetId, assets.id))
    .where(and(where))
    .groupBy(alignmentItems.assetId, alignmentItems.id, annotations.status)
    .all();

  const countsByAssetId = new Map<string, StatusCounts>();
  const countsByItemId = new Map<string, StatusCounts>();
  for (const countRow of countRows) {
    const assetCounts = countsByAssetId.get(countRow.assetId) ?? noCounts();
    assetCounts[countRow.status] += countRow.total;
    countsByAssetId.set(countRow.assetId, assetCounts);

    const itemCounts = countsByItemId.get(countRow.itemId) ?? noCounts();
    itemCounts[countRow.status] += countRow.total;
    countsByItemId.set(countRow.itemId, itemCounts);
  }
  return { countsByAssetId, countsByItemId };
}

/** How many views, or context items, each asset of a project has. */
export async function countRowsByAsset(
  db: Db,
  table: typeof alignmentItems | typeof contextItems,
  projectId: string,
) {
  const countRows = await db
    .select({ assetId: table.assetId, total: count() })
    .from(table)
    .innerJoin(assets, eq(table.assetId, assets.id))
    .where(eq(assets.projectId, projectId))
    .groupBy(table.assetId)
    .all();
  return new Map(countRows.map((countRow) => [countRow.assetId, countRow.total]));
}

export function countByProject(db: Db, projectId: string) {
  return countAnnotations(db, eq(assets.projectId, projectId));
}
