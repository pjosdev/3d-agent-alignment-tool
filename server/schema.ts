import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import type {
  AnnotationStatus,
  AuthorKind,
  ContextKind,
  JsonValue,
  MessageKind,
} from "../shared/model";

function createdAtColumn() {
  return integer("created_at", { mode: "timestamp_ms" }).notNull();
}

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAtColumn(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAtColumn(),
});

export const loginAttempts = sqliteTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  firstAt: integer("first_at", { mode: "timestamp_ms" }).notNull(),
});

export const agentTokens = sqliteTable("agent_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAtColumn(),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
});

export const projects = sqliteTable("projects", {
  ownerId: text("owner_id").references(() => users.id),
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: createdAtColumn(),
});

export const assets = sqliteTable(
  "assets",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: createdAtColumn(),
  },
  (table) => [index("assets_project_idx").on(table.projectId)],
);

export const assetLinks = sqliteTable(
  "asset_links",
  {
    parentId: text("parent_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    childId: text("child_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.parentId, table.childId] }),
    index("asset_links_child_idx").on(table.childId),
  ],
);

/** One view of a building. Its image is in R2 under the item's id. */
export const alignmentItems = sqliteTable(
  "alignment_items",
  {
    id: text("id").primaryKey(),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    mediaType: text("media_type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    createdAt: createdAtColumn(),
  },
  (table) => [index("alignment_items_asset_idx").on(table.assetId)],
);

export const annotations = sqliteTable(
  "annotations",
  {
    id: text("id").primaryKey(),
    alignmentItemId: text("alignment_item_id")
      .notNull()
      .references(() => alignmentItems.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    boxX: real("box_x").notNull(),
    boxY: real("box_y").notNull(),
    boxWidth: real("box_width").notNull(),
    boxHeight: real("box_height").notNull(),
    statement: text("statement").notNull(),
    status: text("status").$type<AnnotationStatus>().notNull().default("open"),
    createdBy: text("created_by").notNull(),
    createdAt: createdAtColumn(),
  },
  (table) => [uniqueIndex("annotations_number_idx").on(table.alignmentItemId, table.number)],
);

export const messages = sqliteTable(
  "messages",
  {
    // Counts up, so "who spoke last" never depends on two clocks or a tie.
    id: integer("id").primaryKey({ autoIncrement: true }),
    annotationId: text("annotation_id")
      .notNull()
      .references(() => annotations.id, { onDelete: "cascade" }),
    kind: text("kind").$type<MessageKind>().notNull(),
    author: text("author").$type<AuthorKind>().notNull(),
    authorName: text("author_name").notNull(),
    text: text("text").notNull(),
    data: text("data", { mode: "json" }).$type<JsonValue>(),
    /** The page this message carries, or for a saved value the page it was saved from. */
    pageTitle: text("page_title"),
    pageHtml: text("page_html"),
    createdAt: createdAtColumn(),
  },
  (table) => [index("messages_annotation_idx").on(table.annotationId)],
);

export const contextItems = sqliteTable(
  "context_items",
  {
    id: text("id").primaryKey(),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    kind: text("kind").$type<ContextKind>().notNull(),
    title: text("title").notNull(),
    note: text("note").notNull(),
    url: text("url"),
    /** Set when there is an image in R2 under the item's id. */
    mediaType: text("media_type"),
    createdAt: createdAtColumn(),
  },
  (table) => [index("context_items_asset_idx").on(table.assetId)],
);

/**
 * A short-lived upload address for an agent. MCP can't carry a file from the agent's computer, so the
 * agent is given one of these and sends the file there with `curl`.
 */
export const uploadLinks = sqliteTable("upload_links", {
  tokenHash: text("token_hash").primaryKey(),
  assetId: text("asset_id")
    .notNull()
    .references(() => assets.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});
