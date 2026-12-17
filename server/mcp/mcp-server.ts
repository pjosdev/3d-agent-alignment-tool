// The tools agents get. Each one answers one question, so an agent never has to read everything to
// find one thing. Agents can add things; they cannot decide anything.
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { STATUS_RULE, type JsonValue } from "../../shared/model";
import { getAlignmentItemOrThrow, toAnnotation } from "../data/alignment-items";
import {
  addAnnotations,
  getAgreements,
  getAnnotationOrThrow,
  getThread,
  getWaiting,
  postReply,
  rewordAnnotation,
} from "../data/annotations";
import { getAssetDetail } from "../data/assets";
import { getContextItemOrThrow } from "../data/context-items";
import { boxToPixels, readImageForAgent } from "../data/media";
import { search } from "../data/search";
import { getDb, type Env } from "../db";
import { AppError } from "../errors";
import {
  agentPageSchema,
  jsonDataSchema,
  newAnnotationSchema,
  replyTextSchema,
  statementSchema,
} from "../inputs";
import { registerAddTools } from "./add-tools";
import { INSTRUCTIONS, PAGE_DESCRIPTION } from "./instructions";
import { ADDS_ONLY, jsonResult } from "./results";

const READ_ONLY = { readOnlyHint: true };

type Crop = ReturnType<typeof boxToPixels>;

async function imageResult(env: Env, key: string, caption: string, crop?: Crop) {
  const image = await readImageForAgent(env, key);
  return {
    content: [
      {
        type: "text" as const,
        text: crop ? caption + " Pixel bounds " + JSON.stringify(crop) : caption,
      },
      { type: "image" as const, data: image.base64, mimeType: image.mediaType },
    ],
  };
}

/** The image behind an alignment item, an annotation (its box only) or a context item. */
async function getImage(env: Env, id: string) {
  const db = getDb(env);
  if (id.startsWith("item_")) {
    const item = await getAlignmentItemOrThrow(db, id);
    return imageResult(env, item.id, `View "${item.title}", ${item.width}x${item.height} pixels.`);
  }
  if (id.startsWith("annotation_")) {
    const row = await getAnnotationOrThrow(db, id);
    const annotation = toAnnotation(row);
    const item = await getAlignmentItemOrThrow(db, row.alignmentItemId);
    const crop = boxToPixels(annotation.box, item.width, item.height);
    const caption = `The box of annotation ${annotation.number} on view "${item.title}": ${JSON.stringify(annotation.box)}.`;
    return imageResult(env, item.id, caption, crop);
  }
  if (id.startsWith("context_")) {
    const contextItem = await getContextItemOrThrow(db, id);
    if (contextItem.mediaType === null) {
      throw new AppError(400, `This context item is a link, not an image: ${contextItem.url}`);
    }
    return imageResult(env, contextItem.id, `Context image "${contextItem.title}".`);
  }
  throw new AppError(400, "Give the id of an alignment item, an annotation or a context item.");
}

function registerReadTools(server: McpServer, env: Env) {
  const db = getDb(env);

  server.registerTool(
    "search",
    {
      description:
        "Find assets, annotation statements and context items containing some text. Without a query, lists assets.",
      inputSchema: z.object({
        query: z.string().max(200).optional(),
        project: z.string().optional().describe("Only this project: its name or id"),
      }),
      annotations: READ_ONLY,
    },
    async ({ query, project }) => jsonResult(await search(db, query, project)),
  );

  server.registerTool(
    "get_asset",
    {
      description:
        "One asset: its parents, children, alignment items (with how many annotations are open, agreed and rejected) and context items.",
      inputSchema: z.object({ asset_id: z.string() }),
      annotations: READ_ONLY,
    },
    async ({ asset_id }) => jsonResult(await getAssetDetail(db, asset_id)),
  );

  server.registerTool(
    "get_agreements",
    {
      description: `An asset's statements with status, box and what the user saved, without the discussions. ${STATUS_RULE}`,
      inputSchema: z.object({ asset_id: z.string() }),
      annotations: READ_ONLY,
    },
    async ({ asset_id }) => jsonResult(await getAgreements(db, asset_id)),
  );

  server.registerTool(
    "get_waiting",
    {
      description:
        "Annotations where the user spoke last, with their last message: what you still have to read.",
      inputSchema: z.object({ asset_id: z.string().optional() }),
      annotations: READ_ONLY,
    },
    async ({ asset_id }) => jsonResult(await getWaiting(db, asset_id)),
  );

  server.registerTool(
    "get_thread",
    {
      description: "One annotation with its full discussion, including data and pages.",
      inputSchema: z.object({ annotation_id: z.string() }),
      annotations: READ_ONLY,
    },
    async ({ annotation_id }) => jsonResult(await getThread(db, annotation_id)),
  );

  server.registerTool(
    "get_image",
    {
      description:
        "Look at an image. Give an alignment item id for the whole view, an annotation id for the view with box coordinates, or a context item id.",
      inputSchema: z.object({ id: z.string() }),
      annotations: READ_ONLY,
    },
    async ({ id }) => getImage(env, id),
  );
}

function registerWriteTools(server: McpServer, env: Env, agentName: string) {
  const db = getDb(env);
  const author = { kind: "agent" as const, name: agentName };

  server.registerTool(
    "add_annotations",
    {
      description:
        "Say what you see in a view, one statement per box, so the user can agree or reject each. Look at the image with get_image first.",
      inputSchema: z.object({
        alignment_item_id: z.string(),
        annotations: z.array(newAnnotationSchema).min(1).max(30),
      }),
      annotations: ADDS_ONLY,
    },
    async ({ alignment_item_id, annotations }) => {
      const added = await addAnnotations(db, alignment_item_id, annotations, agentName);
      return jsonResult({ added });
    },
  );

  server.registerTool(
    "reply",
    {
      description: "Answer in an annotation's discussion with text (markdown), data and/or a page.",
      inputSchema: z.object({
        annotation_id: z.string(),
        text: replyTextSchema,
        data: jsonDataSchema.optional().describe("Any JSON worth keeping with this message"),
        page: agentPageSchema.optional().describe(PAGE_DESCRIPTION),
      }),
      annotations: ADDS_ONLY,
    },
    async ({ annotation_id, text, data, page }) => {
      const hasNothing = !text.trim() && data === undefined && !page;
      if (hasNothing) {
        throw new AppError(400, "Send text, data or a page.");
      }
      await postReply(db, annotation_id, author, { text, data: data as JsonValue, page });
      return jsonResult({ ok: true });
    },
  );

  server.registerTool(
    "reword",
    {
      description:
        "Change the statement of an open annotation. Agreed and rejected ones are locked: reply with your proposal instead.",
      inputSchema: z.object({ annotation_id: z.string(), statement: statementSchema }),
    },
    async ({ annotation_id, statement }) => {
      await rewordAnnotation(db, annotation_id, statement);
      return jsonResult({ ok: true });
    },
  );
}

export function buildMcpServer(env: Env, agentName: string, origin: string) {
  const server = new McpServer({ name: "align", version: "1.0.0" }, { instructions: INSTRUCTIONS });
  registerReadTools(server, env);
  registerWriteTools(server, env, agentName);
  registerAddTools(server, env, origin);
  return server;
}
