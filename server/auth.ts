// Password accounts, server-side sessions in an
// HttpOnly cookie, lockout after repeated failures, and a token for each agent.
import { and, eq, gt, sql } from "drizzle-orm";

import type { Db } from "./db";
import { agentTokens, loginAttempts, sessions, users } from "./schema";
import { randomToken, sha256Hex } from "./tokens";

export const SESSION_COOKIE = "align_session";
export const SESSION_DAYS = 30;
const ONE_DAY_MS = 86_400_000;

export type SignedInUser = { id: string; email: string };

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function createSession(db: Db, userId: string) {
  const token = randomToken();
  await db.insert(sessions).values({
    tokenHash: await sha256Hex(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * ONE_DAY_MS),
    createdAt: new Date(),
  });
  return token;
}

export async function deleteSession(db: Db, token: string | undefined) {
  if (!token) {
    return;
  }
  await db.delete(sessions).where(eq(sessions.tokenHash, await sha256Hex(token)));
}

export async function findSessionUser(db: Db, token: string | undefined) {
  if (!token) {
    return null;
  }
  const user = await db
    .select({ id: users.id, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, await sha256Hex(token)), gt(sessions.expiresAt, new Date())))
    .get();
  return user ?? null;
}

/** The token from an `Authorization: Bearer <token>` header, if there is one. */
export function readBearerToken(authorizationHeader: string | undefined) {
  if (!authorizationHeader?.startsWith("Bearer ")) {
    return undefined;
  }
  return authorizationHeader.slice("Bearer ".length).trim();
}

export async function findAgent(db: Db, token: string | undefined) {
  if (!token) {
    return null;
  }
  const agent = await db
    .select({
      lastUsedAt: agentTokens.lastUsedAt,
      id: agentTokens.id,
      userId: agentTokens.userId,
      name: agentTokens.name,
    })
    .from(agentTokens)
    .where(eq(agentTokens.tokenHash, await sha256Hex(token)))
    .get();
  if (!agent) {
    return null;
  }
  if (!agent.lastUsedAt || Date.now() - agent.lastUsedAt.getTime() > 60000)
    await db
      .update(agentTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(agentTokens.id, agent.id));
  return agent;
}

// ---------- lockout ----------

const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_IP = 20;
const MAX_FAILURES_PER_EMAIL_AND_IP = 5;

function ipAttemptKey(ipAddress: string) {
  return `ip:${ipAddress}`;
}

// Counted per address as well, so a stranger guessing your password can't lock you out.
function emailAndIpAttemptKey(email: string, ipAddress: string) {
  return `email:${email}|ip:${ipAddress}`;
}

export async function isLockedOut(db: Db, ipAddress: string, email: string) {
  const attemptRows = await db
    .select()
    .from(loginAttempts)
    .where(
      sql`${loginAttempts.key} in (${ipAttemptKey(ipAddress)}, ${emailAndIpAttemptKey(email, ipAddress)})`,
    )
    .all();

  return attemptRows.some((attemptRow) => {
    const isInsideWindow = Date.now() - attemptRow.firstAt.getTime() < LOCKOUT_WINDOW_MS;

    let maxFailures = MAX_FAILURES_PER_EMAIL_AND_IP;
    if (attemptRow.key.startsWith("ip:")) {
      maxFailures = MAX_FAILURES_PER_IP;
    }

    return isInsideWindow && attemptRow.count >= maxFailures;
  });
}

export async function recordFailure(db: Db, ipAddress: string, email: string) {
  const now = new Date();
  const windowStartedAfter = now.getTime() - LOCKOUT_WINDOW_MS;

  const attemptKeys = [ipAttemptKey(ipAddress), emailAndIpAttemptKey(email, ipAddress)];
  for (const attemptKey of attemptKeys) {
    // A failure after the window has ended starts a new one.
    await db
      .insert(loginAttempts)
      .values({ key: attemptKey, count: 1, firstAt: now })
      .onConflictDoUpdate({
        target: loginAttempts.key,
        set: {
          count: sql`case when ${loginAttempts.firstAt} > ${windowStartedAfter} then ${loginAttempts.count} + 1 else 1 end`,
          firstAt: sql`case when ${loginAttempts.firstAt} > ${windowStartedAfter} then ${loginAttempts.firstAt} else ${now.getTime()} end`,
        },
      });
  }
}

export async function clearFailures(db: Db, ipAddress: string, email: string) {
  const attemptKey = emailAndIpAttemptKey(email, ipAddress);
  await db.delete(loginAttempts).where(eq(loginAttempts.key, attemptKey));
}
