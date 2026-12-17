import { and, asc, eq, max } from "drizzle-orm";

import {
  STATUS_RULE,
  type AnnotationStatus,
  type AnnotationThread,
  type AuthorKind,
  type Box,
  type AgentPage,
  type JsonValue,
  type ThreadMessage,
} from "../../shared/model";
import type { Db } from "../db";
import { AppError, changedSinceYouLooked, notFound } from "../errors";
import { alignmentItems, annotations, assets, projects, messages } from "../schema";
import { newId } from "../tokens";
import { getAlignmentItemOrThrow, toAnnotation } from "./alignment-items";
// Annotations and their discussions. Who may do what is decided by the callers: only the web app
// (a signed-in person) sets a status or saves from a page; agents add, reply and reword.
import { getAssetOrThrow } from "./assets";

type MessageRow = typeof messages.$inferSelect;
export type NewAnnotation = Box & { statement: string };
export type Author = { kind: AuthorKind; name: string };

const LOCKED_MESSAGE =
  "This annotation has been decided, so its statement is locked. Reply with the change you propose.";

export async function getAnnotationOrThrow(db: Db, annotationId: string) {
  const row = await db.select().from(annotations).where(eq(annotations.id, annotationId)).get();
  if (!row) {
    throw notFound("Annotation");
  }
  await getAlignmentItemOrThrow(db, row.alignmentItemId);
  return row;
}

export async function addAnnotations(
  db: Db,
  itemId: string,
  newAnnotations: NewAnnotation[],
  createdBy: string,
) {
  await getAlignmentItemOrThrow(db, itemId);
  const highest = await db
    .select({ number: max(annotations.number) })
    .from(annotations)
    .where(eq(annotations.alignmentItemId, itemId))
    .get();
  let nextNumber = (highest?.number ?? 0) + 1;

  const added: { id: string; number: number; statement: string }[] = [];
  for (const newAnnotation of newAnnotations) {
    const id = newId("annotation");
    await db.insert(annotations).values({
      id,
      alignmentItemId: itemId,
      number: nextNumber,
      boxX: newAnnotation.x,
      boxY: newAnnotation.y,
      boxWidth: newAnnotation.width,
      boxHeight: newAnnotation.height,
      statement: newAnnotation.statement,
      createdBy,
      createdAt: new Date(),
    });
    added.push({ id, number: nextNumber, statement: newAnnotation.statement });
    nextNumber += 1;
  }
  return added;
}

function toThreadMessage(row: MessageRow): ThreadMessage {
  let page: AgentPage | null = null;
  if (row.pageTitle !== null && row.pageHtml !== null) {
    page = { title: row.pageTitle, html: row.pageHtml };
  }
  let savedFromPage: string | null = null;
  if (row.kind === "saved_value") {
    savedFromPage = row.pageTitle;
  }
  return {
    id: row.id,
    kind: row.kind,
    author: row.author,
    authorName: row.authorName,
    text: row.text,
    data: row.data ?? null,
    page,
    savedFromPage,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getThread(db: Db, annotationId: string): Promise<AnnotationThread> {
  await getAnnotationOrThrow(db, annotationId);
  const found = await db
    .select({ annotation: annotations, item: alignmentItems, asset: assets })
    .from(annotations)
    .innerJoin(alignmentItems, eq(annotations.alignmentItemId, alignmentItems.id))
    .innerJoin(assets, eq(alignmentItems.assetId, assets.id))
    .where(eq(annotations.id, annotationId))
    .get();
  if (!found) {
    throw notFound("Annotation");
  }

  const messageRows = await db
    .select()
    .from(messages)
    .where(eq(messages.annotationId, annotationId))
    .orderBy(asc(messages.id))
    .all();

  return {
    annotation: toAnnotation(found.annotation),
    alignmentItem: { id: found.item.id, title: found.item.title },
    asset: { id: found.asset.id, name: found.asset.name },
    messages: messageRows.map(toThreadMessage),
  };
}

export async function postReply(
  db: Db,
  annotationId: string,
  author: Author,
  reply: { text: string; data?: JsonValue; page?: AgentPage },
) {
  await getAnnotationOrThrow(db, annotationId);
  await db.insert(messages).values({
    annotationId,
    kind: "reply",
    author: author.kind,
    authorName: author.name,
    text: reply.text,
    data: reply.data ?? null,
    pageTitle: reply.page?.title ?? null,
    pageHtml: reply.page?.html ?? null,
    createdAt: new Date(),
  });
}

export async function saveFromPage(
  db: Db,
  annotationId: string,
  pageMessageId: number,
  values: JsonValue,
) {
  await getAnnotationOrThrow(db, annotationId);
  const pageMessage = await db
    .select()
    .from(messages)
    .where(and(eq(messages.id, pageMessageId), eq(messages.annotationId, annotationId)))
    .get();
  if (!pageMessage || pageMessage.pageHtml === null) {
    throw notFound("Page");
  }
  await db.insert(messages).values({
    annotationId,
    kind: "saved_value",
    author: "you",
    authorName: "You",
    text: "",
    data: values,
    pageTitle: pageMessage.pageTitle,
    createdAt: new Date(),
  });
}

/** The statement you read comes along: an agent can reword an open one while you decide. */
export async function setStatus(
  db: Db,
  annotationId: string,
  status: AnnotationStatus,
  seenStatement: string,
) {
  await getAnnotationOrThrow(db, annotationId);
  const changed = await db
    .update(annotations)
    .set({ status })
    .where(and(eq(annotations.id, annotationId), eq(annotations.statement, seenStatement)))
    .returning({ id: annotations.id });
  if (changed.length === 0) {
    await getAnnotationOrThrow(db, annotationId);
    throw changedSinceYouLooked();
  }
}

export async function rewordAnnotation(db: Db, annotationId: string, statement: string) {
  // One statement, so a decision made at the same moment can't be overwritten.
  await getAnnotationOrThrow(db, annotationId);
  const changed = await db
    .update(annotations)
    .set({ statement })
    .where(and(eq(annotations.id, annotationId), eq(annotations.status, "open")))
    .returning({ id: annotations.id });
  if (changed.length === 0) {
    await getAnnotationOrThrow(db, annotationId);
    throw new AppError(409, LOCKED_MESSAGE);
  }
}

/** The latest value saved from each page, for every annotation on the asset that has one. */
async function savedValuesByAnnotation(db: Db, assetId: string) {
  const savedRows = await db
    .select({ annotationId: messages.annotationId, page: messages.pageTitle, data: messages.data })
    .from(messages)
    .innerJoin(annotations, eq(messages.annotationId, annotations.id))
    .innerJoin(alignmentItems, eq(annotations.alignmentItemId, alignmentItems.id))
    .where(and(eq(alignmentItems.assetId, assetId), eq(messages.kind, "saved_value")))
    .orderBy(asc(messages.id))
    .all();

  const savedByAnnotationId = new Map<string, Record<string, JsonValue>>();
  for (const savedRow of savedRows) {
    const savedValues = savedByAnnotationId.get(savedRow.annotationId) ?? {};
    // Later saves from the same page replace earlier ones.
    savedValues[savedRow.page ?? "page"] = savedRow.data ?? null;
    savedByAnnotationId.set(savedRow.annotationId, savedValues);
  }
  return savedByAnnotationId;
}

/** Everything decided or proposed about an asset, without the discussions. */
export async function getAgreements(db: Db, assetId: string) {
  const asset = await getAssetOrThrow(db, assetId);
  if (!asset) {
    throw notFound("Asset");
  }

  const rows = await db
    .select({ annotation: annotations, item: alignmentItems })
    .from(annotations)
    .innerJoin(alignmentItems, eq(annotations.alignmentItemId, alignmentItems.id))
    .where(eq(alignmentItems.assetId, assetId))
    .orderBy(asc(alignmentItems.createdAt), asc(annotations.number))
    .all();
  const savedByAnnotationId = await savedValuesByAnnotation(db, assetId);

  const statements = rows.map(({ annotation, item }) => {
    const { id, number, status, statement, box } = toAnnotation(annotation);
    return {
      annotation_id: id,
      alignment_item: { id: item.id, title: item.title },
      number,
      status,
      statement,
      box,
      saved_values: savedByAnnotationId.get(id),
    };
  });

  return { asset: { id: asset.id, name: asset.name }, rule: STATUS_RULE, statements };
}

/** Annotations where the person spoke last: what an agent still has to read. */
export async function getWaiting(db: Db, assetId?: string) {
  const lastMessage = db
    .select({ annotationId: messages.annotationId, lastId: max(messages.id).as("last_id") })
    .from(messages)
    .groupBy(messages.annotationId)
    .as("last_message");

  let onlyThisAsset = undefined;
  if (assetId) {
    onlyThisAsset = eq(assets.id, assetId);
  }

  const rows = await db
    .select({ annotation: annotations, item: alignmentItems, asset: assets, message: messages })
    .from(lastMessage)
    .innerJoin(messages, eq(messages.id, lastMessage.lastId))
    .innerJoin(annotations, eq(annotations.id, lastMessage.annotationId))
    .innerJoin(alignmentItems, eq(annotations.alignmentItemId, alignmentItems.id))
    .innerJoin(assets, eq(alignmentItems.assetId, assets.id))
    .innerJoin(projects, eq(assets.projectId, projects.id))
    .where(and(eq(projects.ownerId, db.ownerId), eq(messages.author, "you"), onlyThisAsset))
    .orderBy(asc(messages.id))
    .all();

  const waiting = rows.map(({ annotation, item, asset, message }) => {
    const threadMessage = toThreadMessage(message);
    return {
      annotation_id: annotation.id,
      number: annotation.number,
      status: annotation.status,
      statement: annotation.statement,
      asset: { id: asset.id, name: asset.name },
      alignment_item: { id: item.id, title: item.title },
      your_last_message: {
        text: threadMessage.text,
        saved_from_page: threadMessage.savedFromPage ?? undefined,
        saved_value: threadMessage.data ?? undefined,
      },
    };
  });

  return { rule: STATUS_RULE, waiting };
}
