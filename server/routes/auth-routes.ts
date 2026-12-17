// Sign in, sign out, and who am I.
import { eq } from "drizzle-orm";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";

import {
  clearFailures,
  createSession,
  deleteSession,
  isLockedOut,
  normalizeEmail,
  recordFailure,
  SESSION_COOKIE,
  SESSION_DAYS,
} from "../auth";
import { getDb } from "../db";
import type { ApiApp } from "../hono-types";
import { readBody } from "../http";
import { hashPassword } from "../password";
import { verifyPassword } from "../password";
import { users } from "../schema";

const SECONDS_PER_DAY = 86_400;

// Checked when the account doesn't exist, so timing doesn't reveal whether it does.
const DUMMY_PASSWORD_HASH =
  "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

const signInSchema = z.object({ email: z.string().max(320), password: z.string().max(1000) });

function isRegistrationEmail(email: string) {
  if (email.length > 254) return false;
  const [local, domain, extra] = email.split("@");
  if (!local || !domain || extra !== undefined || local.length > 64) return false;
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local))
    return false;
  const labels = domain.split(".");
  return (
    labels.length > 1 &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  );
}

export function registerAuthRoutes(app: ApiApp) {
  // Require email at registration only so existing usernames can still sign in.
  app.post("/api/auth/register", async (context) => {
    const input = await context.req.json().catch(() => null);
    const email = typeof input?.email === "string" ? normalizeEmail(input.email) : "";
    if (!isRegistrationEmail(email)) {
      return context.json({ error: "Enter a valid email address." }, 400);
    }
    if (
      typeof input?.password !== "string" ||
      input.password.length < 12 ||
      input.password.length > 256
    ) {
      return context.json({ error: "Choose a password with 12–256 characters." }, 400);
    }
    const passwordHash = await hashPassword(input.password);
    const result = await getDb(context.env)
      .insert(users)
      .values({ id: crypto.randomUUID(), email, passwordHash, createdAt: new Date() })
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (!result.length)
      return context.json({ error: "That email address is already registered." }, 409);
    return context.json({ ok: true }, 201);
  });

  app.post("/api/auth/login", async (context) => {
    const db = getDb(context.env);
    const input = await readBody(context, signInSchema);
    const email = normalizeEmail(input.email);
    const ipAddress = context.req.header("cf-connecting-ip") ?? "local";
    if (await isLockedOut(db, ipAddress, email)) {
      return context.json({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    }

    const user = await db.select().from(users).where(eq(users.email, email)).get();
    // Always run a hash, account or not.
    const storedHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
    const isPasswordCorrect = await verifyPassword(input.password, storedHash);
    if (!user || !isPasswordCorrect) {
      await recordFailure(db, ipAddress, email);
      return context.json({ error: "Wrong email or password." }, 401);
    }

    await clearFailures(db, ipAddress, email);
    await deleteSession(db, getCookie(context, SESSION_COOKIE));
    const sessionToken = await createSession(db, user.id);
    setCookie(context, SESSION_COOKIE, sessionToken, {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      maxAge: SESSION_DAYS * SECONDS_PER_DAY,
    });
    return context.json({ id: user.id, email: user.email });
  });

  app.post("/api/auth/logout", async (context) => {
    await deleteSession(getDb(context.env), getCookie(context, SESSION_COOKIE));
    deleteCookie(context, SESSION_COOKIE, { path: "/", secure: true });
    return context.json({ ok: true });
  });

  app.get("/api/auth/me", (context) => context.json(context.get("user")));
}
