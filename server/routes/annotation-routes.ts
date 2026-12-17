// The person's side of a discussion: reply, decide, and save from an agent's page.
import { z } from "zod";

import type { JsonValue } from "../../shared/model";
import { getThread, postReply, saveFromPage, setStatus } from "../data/annotations";
import { getDb } from "../db";
import type { ApiApp } from "../hono-types";
import { readBody } from "../http";
import { jsonDataSchema, replyTextSchema, statusSchema } from "../inputs";

const statusChangeSchema = z.object({ status: statusSchema, statement: z.string() });
const replySchema = z.object({ text: replyTextSchema.trim().min(1) });
const savedValueSchema = z.object({ pageMessageId: z.number().int(), values: jsonDataSchema });

export function registerAnnotationRoutes(app: ApiApp) {
  app.get("/api/annotations/:annotationId", async (context) => {
    const annotationId = context.req.param("annotationId");
    return context.json(await getThread(getDb(context.env), annotationId));
  });

  app.patch("/api/annotations/:annotationId", async (context) => {
    const { status, statement } = await readBody(context, statusChangeSchema);
    const annotationId = context.req.param("annotationId");
    await setStatus(getDb(context.env), annotationId, status, statement);
    return context.json({ ok: true });
  });

  app.post("/api/annotations/:annotationId/messages", async (context) => {
    const { text } = await readBody(context, replySchema);
    const annotationId = context.req.param("annotationId");
    const author = { kind: "you" as const, name: "You" };
    await postReply(getDb(context.env), annotationId, author, { text });
    return context.json({ ok: true });
  });

  app.post("/api/annotations/:annotationId/saved-values", async (context) => {
    const input = await readBody(context, savedValueSchema);
    const annotationId = context.req.param("annotationId");
    const values = (input.values ?? null) as JsonValue;
    await saveFromPage(getDb(context.env), annotationId, input.pageMessageId, values);
    return context.json({ ok: true });
  });
}
