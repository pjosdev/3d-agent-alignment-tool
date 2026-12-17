// Upload addresses for agents. The address itself is the permission, so it is long and random, stored
// only as a hash, good for one asset, and stops working after a few minutes.
import { and, eq, gt, lt } from "drizzle-orm";

import type { Db } from "../db";
import { AppError } from "../errors";
import { assets, projects, uploadLinks } from "../schema";
import { randomToken, sha256Hex } from "../tokens";
import { getAssetOrThrow } from "./assets";

export const UPLOAD_LINK_MINUTES = 15;

/** The secret at the end of a new upload address for this asset. */
export async function createUploadLink(db: Db, assetId: string) {
  await getAssetOrThrow(db, assetId);
  const token = randomToken();
  const now = Date.now();
  const expiresAt = new Date(now + UPLOAD_LINK_MINUTES * 60_000);
  await db.delete(uploadLinks).where(lt(uploadLinks.expiresAt, new Date(now)));
  await db.insert(uploadLinks).values({ tokenHash: await sha256Hex(token), assetId, expiresAt });
  return token;
}

export async function findUploadLinkOrThrow(db: Db, token: string) {
  const tokenHash = await sha256Hex(token);
  const uploadLink = await db
    .select({ assetId: uploadLinks.assetId, ownerId: projects.ownerId })
    .from(uploadLinks)
    .innerJoin(assets, eq(assets.id, uploadLinks.assetId))
    .innerJoin(projects, eq(projects.id, assets.projectId))
    .where(and(eq(uploadLinks.tokenHash, tokenHash), gt(uploadLinks.expiresAt, new Date())))
    .get();
  if (!uploadLink?.ownerId) {
    throw new AppError(
      404,
      "This upload link is wrong or has expired. Get a new one with create_upload_link.",
    );
  }
  return uploadLink;
}
