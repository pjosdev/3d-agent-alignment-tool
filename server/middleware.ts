// Every /api/* request needs a signed-in person, apart from signing in and using an upload link.
// Every /mcp request needs an agent token. Agent tokens are never accepted on /api/*, so an agent
// can't decide an annotation or save a value.
import { getCookie } from "hono/cookie";
import { csrf } from "hono/csrf";

import { findAgent, findSessionUser, readBearerToken, SESSION_COOKIE } from "./auth";
import { getDb } from "./db";
import type { ApiApp } from "./hono-types";

const UPLOAD_LINK_PATH = /^\/api\/upload\/[^/]+$/;

/** Used from the command line: no cookie, and the address itself is the permission. */
function isUploadLinkRequest(method: string, path: string) {
  return method === "POST" && UPLOAD_LINK_PATH.test(path);
}

export function installMiddleware(app: ApiApp) {
  app.use("*", async (context, next) => {
    const key = context.req.header("cf-connecting-ip") ?? "local";
    const limiter =
      context.req.path === "/api/auth/register" ? context.env.SIGNUPS : context.env.REQUESTS;
    if (limiter && !(await limiter.limit({ key })).success) {
      return context.json({ error: "Too many requests. Try again in a minute." }, 429);
    }
    return next();
  });
  // The session cookie would ride along on a form posted from another site.
  const checkCsrf = csrf();
  app.use("/api/*", async (context, next) => {
    if (isUploadLinkRequest(context.req.method, context.req.path)) {
      return next();
    }
    return checkCsrf(context, next);
  });

  app.use("/api/*", async (context, next) => {
    await next();
    if (!context.res.headers.has("Cache-Control")) {
      context.res.headers.set("Cache-Control", "no-store");
    }
  });

  app.use("/api/*", async (context, next) => {
    const isSignInRequest =
      context.req.method === "POST" &&
      ["/api/auth/login", "/api/auth/register"].includes(context.req.path);
    if (isSignInRequest || isUploadLinkRequest(context.req.method, context.req.path)) {
      return next();
    }
    const sessionToken = getCookie(context, SESSION_COOKIE);
    const user = await findSessionUser(getDb(context.env), sessionToken);
    if (!user) {
      return context.json({ error: "unauthorized" }, 401);
    }
    context.env = { ...context.env, ownerId: user.id };
    context.set("user", user);
    return next();
  });

  app.use("/mcp", async (context, next) => {
    const bearerToken = readBearerToken(context.req.header("Authorization"));
    const agent = await findAgent(getDb(context.env), bearerToken);
    if (!agent) {
      return context.json({ error: "unauthorized" }, 401, { "WWW-Authenticate": "Bearer" });
    }
    context.env = { ...context.env, ownerId: agent.userId };
    context.set("agentName", agent.name);
    return next();
  });
}
