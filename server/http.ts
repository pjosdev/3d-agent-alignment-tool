import type { z } from "zod";

import { AppError } from "./errors";
import type { ApiContext } from "./hono-types";
import { parseInput } from "./inputs";

export async function readBody<Schema extends z.ZodType>(context: ApiContext, schema: Schema) {
  let body: unknown;
  try {
    body = await context.req.json();
  } catch {
    throw new AppError(400, "Send JSON.");
  }
  return parseInput(schema, body);
}

/** A multipart upload: its text fields, and the file if there is one. */
export async function readUpload(context: ApiContext) {
  const form = await context.req.parseBody();
  const textFields: Record<string, string> = {};
  let file: File | null = null;
  for (const [fieldName, value] of Object.entries(form)) {
    if (value instanceof File) {
      file = value;
    } else if (typeof value === "string") {
      textFields[fieldName] = value;
    }
  }
  return { textFields, file };
}
