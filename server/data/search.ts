import { and, asc, eq, or, sql, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

import { STATUS_RULE } from "../../shared/model";
import type { Db } from "../db";
import { alignmentItems, annotations, assets, contextItems, projects } from "../schema";

const MAX_MATCHES = 20;
const MAX_ASSETS_WHEN_LISTING = 200;

/** `column` contains `query`, ignoring case. `%` and `_` in the query are ordinary characters. */
function contains(column: SQLiteColumn, query: string): SQL {
  const escapedQuery = query.replace(/[\\%_]/g, (character) => `\\${character}`);
  return sql`${column} like ${`%${escapedQuery}%`} escape '\\'`;
}

/** Limits results to one project, given by id or by name. */
function inProject(project: string | undefined) {
  if (!project) {
    return undefined;
  }
  return or(eq(projects.id, project), sql`lower(${projects.name}) = lower(${project})`);
}

export async function search(db: Db, query: string | undefined, project: string | undefined) {
  let assetMatches = undefined;
  let assetLimit = MAX_ASSETS_WHEN_LISTING;
  if (query) {
    assetMatches = contains(assets.name, query);
    assetLimit = MAX_MATCHES;
  }

  const foundAssets = await db
    .select({ asset_id: assets.id, name: assets.name, project: projects.name })
    .from(assets)
    .innerJoin(projects, eq(assets.projectId, projects.id))
    .where(and(assetMatches, eq(projects.ownerId, db.ownerId), inProject(project)))
    .orderBy(asc(projects.name), asc(assets.name))
    .limit(assetLimit)
    .all();
  if (!query) {
    return { assets: foundAssets };
  }

  const foundAnnotations = await db
    .select({
      annotation_id: annotations.id,
      status: annotations.status,
      statement: annotations.statement,
      asset_id: assets.id,
      asset: assets.name,
    })
    .from(annotations)
    .innerJoin(alignmentItems, eq(annotations.alignmentItemId, alignmentItems.id))
    .innerJoin(assets, eq(alignmentItems.assetId, assets.id))
    .innerJoin(projects, eq(assets.projectId, projects.id))
    .where(
      and(
        contains(annotations.statement, query),
        eq(projects.ownerId, db.ownerId),
        inProject(project),
      ),
    )
    .limit(MAX_MATCHES)
    .all();

  const foundContextItems = await db
    .select({
      context_item_id: contextItems.id,
      title: contextItems.title,
      asset_id: assets.id,
      asset: assets.name,
    })
    .from(contextItems)
    .innerJoin(assets, eq(contextItems.assetId, assets.id))
    .innerJoin(projects, eq(assets.projectId, projects.id))
    .where(
      and(
        or(
          contains(contextItems.title, query),
          contains(contextItems.note, query),
          contains(contextItems.url, query),
        ),
        eq(projects.ownerId, db.ownerId),
        inProject(project),
      ),
    )
    .limit(MAX_MATCHES)
    .all();

  return {
    rule: STATUS_RULE,
    assets: foundAssets,
    annotations: foundAnnotations,
    context_items: foundContextItems,
  };
}
