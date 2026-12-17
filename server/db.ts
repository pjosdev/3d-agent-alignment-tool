import { drizzle } from "drizzle-orm/d1";

import * as schema from "./schema";

// No secrets needed: passwords, sessions and agent tokens all live (hashed) in D1.
export type Env = {
  DB: D1Database;
  REQUESTS?: RateLimit;
  SIGNUPS?: RateLimit;
  MEDIA: R2Bucket;
  ownerId?: string;
};

export const getDb = (env: Env) =>
  Object.assign(drizzle(env.DB, { schema }), { ownerId: env.ownerId ?? "" });
export type Db = ReturnType<typeof getDb>;
