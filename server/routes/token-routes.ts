// A token for each agent. The token is shown once; only its hash is kept.
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "../db";
import type { ApiApp } from "../hono-types";
import { readBody } from "../http";
import { nameSchema } from "../inputs";
import { agentTokens } from "../schema";
import { newId, randomToken, sha256Hex } from "../tokens";

export function registerTokenRoutes(app: ApiApp) {
  app.get("/api/agent-tokens", async (context) => {
    const tokenRows = await getDb(context.env)
      .select({
        id: agentTokens.id,
        name: agentTokens.name,
        createdAt: agentTokens.createdAt,
        lastUsedAt: agentTokens.lastUsedAt,
      })
      .from(agentTokens)
      .where(eq(agentTokens.userId, context.get("user").id))
      .orderBy(asc(agentTokens.createdAt))
      .all();
    return context.json(tokenRows);
  });

  app.post("/api/agent-tokens", async (context) => {
    const { name } = await readBody(context, z.object({ name: nameSchema }));
    const token = randomToken();
    await getDb(context.env)
      .insert(agentTokens)
      .values({
        id: newId("id"),
        userId: context.get("user").id,
        name,
        tokenHash: await sha256Hex(token),
        createdAt: new Date(),
      });
    return context.json({ name, token });
  });

  app.delete("/api/agent-tokens/:tokenId", async (context) => {
    const tokenId = context.req.param("tokenId");
    await getDb(context.env)
      .delete(agentTokens)
      .where(and(eq(agentTokens.id, tokenId), eq(agentTokens.userId, context.get("user").id)));
    return context.json({ ok: true });
  });
}
