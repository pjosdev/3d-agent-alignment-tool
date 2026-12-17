import { z } from "zod";

import { createAsset } from "../data/assets";
import {
  createProject,
  deleteProject,
  getProjectDetail,
  listProjects,
  renameProject,
} from "../data/projects";
import { getDb } from "../db";
import type { ApiApp } from "../hono-types";
import { readBody } from "../http";
import { nameSchema } from "../inputs";

const namedSchema = z.object({ name: nameSchema });
const newAssetSchema = z.object({ name: nameSchema, parentId: z.string().optional() });

export function registerProjectRoutes(app: ApiApp) {
  app.get("/api/projects", async (context) => {
    return context.json(await listProjects(getDb(context.env)));
  });

  app.post("/api/projects", async (context) => {
    const { name } = await readBody(context, namedSchema);
    return context.json(await createProject(getDb(context.env), name));
  });

  app.get("/api/projects/:projectId", async (context) => {
    const projectId = context.req.param("projectId");
    return context.json(await getProjectDetail(getDb(context.env), projectId));
  });

  app.patch("/api/projects/:projectId", async (context) => {
    const { name } = await readBody(context, namedSchema);
    await renameProject(getDb(context.env), context.req.param("projectId"), name);
    return context.json({ ok: true });
  });

  app.delete("/api/projects/:projectId", async (context) => {
    await deleteProject(context.env, context.req.param("projectId"));
    return context.json({ ok: true });
  });

  app.post("/api/projects/:projectId/assets", async (context) => {
    const { name, parentId } = await readBody(context, newAssetSchema);
    const projectId = context.req.param("projectId");
    const parentIds = parentId ? [parentId] : [];
    return context.json(await createAsset(getDb(context.env), projectId, name, parentIds));
  });
}
