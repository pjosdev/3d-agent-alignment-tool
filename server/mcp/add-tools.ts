// What agents can add to a project. It counts as soon as it is added, and agents can't change it after.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { createAsset, linkChild } from "../data/assets";
import { createContextItem } from "../data/context-items";
import { downloadImage } from "../data/media";
import { findProjectOrThrow } from "../data/projects";
import { createUploadLink, UPLOAD_LINK_MINUTES } from "../data/upload-links";
import { getDb, type Env } from "../db";
import { nameSchema, noteSchema, webAddressSchema } from "../inputs";
import { ADDS_ONLY, jsonResult } from "./results";

// Fetches something from the web, so Codex asks the user first.
const ADDS_FROM_THE_WEB = { destructiveHint: false, openWorldHint: true };

/** `origin` is the app's own address, as the agent reached it. */
export function registerAddTools(server: McpServer, env: Env, origin: string) {
  registerAssetAdders(server, env);
  registerContextAdders(server, env);
  registerUploadTool(server, env, origin);
}

function registerAssetAdders(server: McpServer, env: Env) {
  const db = getDb(env);

  server.registerTool(
    "create_asset",
    {
      description:
        "Add an asset to a project, optionally as a child of other assets. Search first, so you don't add one that exists: you can't rename or delete it afterwards.",
      inputSchema: z.object({
        project: z.string().describe("The project's name or id"),
        name: nameSchema,
        parent_asset_ids: z.array(z.string()).max(20).optional(),
      }),
      annotations: ADDS_ONLY,
    },
    async ({ project, name, parent_asset_ids }) => {
      const foundProject = await findProjectOrThrow(db, project);
      const asset = await createAsset(db, foundProject.id, name, parent_asset_ids);
      return jsonResult({ asset_id: asset.id, name: asset.name });
    },
  );

  server.registerTool(
    "add_child",
    {
      description: "Put an existing asset under another one in the same project.",
      inputSchema: z.object({ parent_asset_id: z.string(), child_asset_id: z.string() }),
      annotations: ADDS_ONLY,
    },
    async ({ parent_asset_id, child_asset_id }) => {
      await linkChild(db, parent_asset_id, child_asset_id);
      return jsonResult({ ok: true });
    },
  );
}

function registerContextAdders(server: McpServer, env: Env) {
  server.registerTool(
    "add_context_link",
    {
      description:
        "Add a link to an asset's context items: a blog post, doc or other resource, with what to take from it.",
      inputSchema: z.object({
        asset_id: z.string(),
        title: nameSchema,
        url: webAddressSchema,
        note: noteSchema.optional(),
      }),
      annotations: ADDS_ONLY,
    },
    async ({ asset_id, title, url, note }) => {
      const fields = { title, url, note: note ?? "" };
      const added = await createContextItem(env, asset_id, fields, null);
      return jsonResult({ context_item_id: added.id });
    },
  );

  server.registerTool(
    "add_context_image",
    {
      description:
        "Add an image to an asset's context items, such as a material reference, from its web address (PNG, JPEG or WebP). For a file on your computer use create_upload_link.",
      inputSchema: z.object({
        asset_id: z.string(),
        title: nameSchema,
        image_url: webAddressSchema,
        note: noteSchema.optional(),
      }),
      annotations: ADDS_FROM_THE_WEB,
    },
    async ({ asset_id, title, image_url, note }) => {
      const imageFile = await downloadImage(image_url);
      const fields = { title, url: image_url, note: note ?? "" };
      const added = await createContextItem(env, asset_id, fields, imageFile);
      return jsonResult({ context_item_id: added.id });
    },
  );
}

function registerUploadTool(server: McpServer, env: Env, origin: string) {
  const db = getDb(env);

  server.registerTool(
    "create_upload_link",
    {
      description:
        "Upload image files from your computer to an asset, as views (images to annotate) or context images (references). Returns an address to send them to with curl. PNG, JPEG or WebP, up to 20 MB.",
      inputSchema: z.object({ asset_id: z.string() }),
      annotations: ADDS_ONLY,
    },
    async ({ asset_id }) => {
      const token = await createUploadLink(db, asset_id);
      const instructions = uploadInstructions(`${origin}/api/upload/${token}`);
      return { content: [{ type: "text" as const, text: instructions }] };
    },
  );
}

/** Text fields use --form-string, so a title starting with @ or holding a ; is sent as it is. */
function uploadInstructions(address: string) {
  return [
    `Send each image with curl within ${UPLOAD_LINK_MINUTES} minutes, one image per request.`,
    "",
    "A view (an image to annotate):",
    `curl -sS --form-string kind=view --form-string title="Front elevation" -F file=@"/path/to/front.png" ${address}`,
    "",
    "A context image (a reference), with what to take from it:",
    `curl -sS --form-string kind=context --form-string title="Brick" --form-string note="Colour and bond" -F file=@"/path/to/brick.jpg" ${address}`,
    "",
    "The reply gives the new item's id.",
  ].join("\n");
}
