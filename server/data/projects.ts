import { and, asc, count, eq, or, sql } from "drizzle-orm";

import type { ProjectDetail, ProjectSummary } from "../../shared/model";
import type { Db, Env } from "../db";
import { getDb } from "../db";
import { AppError, notFound } from "../errors";
import { alignmentItems, assetLinks, assets, contextItems, projects } from "../schema";
import { newId } from "../tokens";
import { countByProject, countRowsByAsset, noCounts } from "./counts";
import { deleteImages } from "./media";

export async function getProjectOrThrow(db: Db, projectId: string) {
  const project = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, db.ownerId)))
    .get();
  if (!project) {
    throw notFound("Project");
  }
  return project;
}

/** A project by its id, or by its name when only one has it. */
export async function findProjectOrThrow(db: Db, nameOrId: string) {
  const matches = await db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.ownerId, db.ownerId),
        or(eq(projects.id, nameOrId), sql`lower(${projects.name}) = lower(${nameOrId})`),
      ),
    )
    .all();
  const [project, anotherProject] = matches;
  if (!project) {
    throw notFound("Project");
  }
  if (anotherProject) {
    throw new AppError(400, "More than one project has that name. Give its id.");
  }
  return project;
}

export async function listProjects(db: Db): Promise<ProjectSummary[]> {
  return db
    .select({ id: projects.id, name: projects.name, assetCount: count(assets.id) })
    .from(projects)
    .leftJoin(assets, eq(assets.projectId, projects.id))
    .where(eq(projects.ownerId, db.ownerId))
    .groupBy(projects.id)
    .orderBy(asc(projects.name))
    .all();
}

export async function createProject(db: Db, name: string) {
  const id = newId("project");
  await db.insert(projects).values({ id, ownerId: db.ownerId, name, createdAt: new Date() });
  return { id, name };
}

export async function renameProject(db: Db, projectId: string, name: string) {
  await getProjectOrThrow(db, projectId);
  await db.update(projects).set({ name }).where(eq(projects.id, projectId));
}

export async function deleteProject(env: Env, projectId: string) {
  const db = getDb(env);
  await getProjectOrThrow(db, projectId);

  const itemRows = await db
    .select({ id: alignmentItems.id })
    .from(alignmentItems)
    .innerJoin(assets, eq(alignmentItems.assetId, assets.id))
    .where(eq(assets.projectId, projectId))
    .all();
  const contextRows = await db
    .select({ id: contextItems.id })
    .from(contextItems)
    .innerJoin(assets, eq(contextItems.assetId, assets.id))
    .where(eq(assets.projectId, projectId))
    .all();

  await db.delete(projects).where(eq(projects.id, projectId));
  await deleteImages(
    env,
    [...itemRows, ...contextRows].map((row) => row.id),
  );
}

export async function getProjectDetail(db: Db, projectId: string): Promise<ProjectDetail> {
  const project = await getProjectOrThrow(db, projectId);

  const assetRows = await db
    .select({ id: assets.id, name: assets.name })
    .from(assets)
    .where(eq(assets.projectId, projectId))
    .orderBy(asc(assets.name))
    .all();
  const linkRows = await db
    .select({ childId: assetLinks.childId, parentId: assets.id, parentName: assets.name })
    .from(assetLinks)
    .innerJoin(assets, eq(assetLinks.parentId, assets.id))
    .where(eq(assets.projectId, projectId))
    .orderBy(asc(assets.name))
    .all();
  const { countsByAssetId } = await countByProject(db, projectId);
  const viewCounts = await countRowsByAsset(db, alignmentItems, projectId);
  const contextCounts = await countRowsByAsset(db, contextItems, projectId);

  const assetSummaries = assetRows.map((asset) => {
    const parentLinks = linkRows.filter((link) => link.childId === asset.id);
    const childLinks = linkRows.filter((link) => link.parentId === asset.id);
    return {
      ...asset,
      parents: parentLinks.map((link) => ({ id: link.parentId, name: link.parentName })),
      childCount: childLinks.length,
      viewCount: viewCounts.get(asset.id) ?? 0,
      contextCount: contextCounts.get(asset.id) ?? 0,
      counts: countsByAssetId.get(asset.id) ?? noCounts(),
    };
  });

  return { id: project.id, name: project.name, assets: assetSummaries };
}
