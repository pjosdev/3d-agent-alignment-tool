// What the API and the MCP tools accept, checked the same way for both.
import { z } from "zod";

import { ANNOTATION_STATUSES } from "../shared/model";
import { AppError } from "./errors";

const MAX_STATEMENT_LENGTH = 1000;
const MAX_TEXT_LENGTH = 20_000;
// D1 rows are limited to 1 MB.
const MAX_PAGE_LENGTH = 500_000;
const MAX_DATA_LENGTH = 200_000;
// Rounding can put a box's far edge a hair past 1.
const BOX_TOLERANCE = 0.001;

export const nameSchema = z.string().trim().min(1).max(200);
export const noteSchema = z.string().trim().max(5000);
export const statementSchema = z.string().trim().min(1).max(MAX_STATEMENT_LENGTH);
export const statusSchema = z.enum(ANNOTATION_STATUSES);
export const replyTextSchema = z.string().max(MAX_TEXT_LENGTH);
export const webAddressSchema = z.url({ protocol: /^https?$/ }).max(2000);

export const agentPageSchema = z.object({
  title: nameSchema,
  html: z.string().min(1).max(MAX_PAGE_LENGTH),
});

export const jsonDataSchema = z
  .unknown()
  .refine((data) => JSON.stringify(data ?? null).length <= MAX_DATA_LENGTH, {
    message: "Too much data.",
  });

export const newAnnotationSchema = z
  .object({
    x: z.number().min(0).max(1).describe("Left edge, as a fraction of the image width"),
    y: z.number().min(0).max(1).describe("Top edge, as a fraction of the image height"),
    width: z.number().positive().max(1).describe("As a fraction of the image width"),
    height: z.number().positive().max(1).describe("As a fraction of the image height"),
    statement: statementSchema.describe("One thing you see there that can be agreed or rejected"),
  })
  .refine((box) => box.x + box.width <= 1 + BOX_TOLERANCE, {
    message: "The box runs off the right of the image (x + width is over 1).",
  })
  .refine((box) => box.y + box.height <= 1 + BOX_TOLERANCE, {
    message: "The box runs off the bottom of the image (y + height is over 1).",
  });

export function parseInput<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.infer<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.join(".") ?? "";
    throw new AppError(400, `${where} ${issue?.message ?? "Invalid input."}`.trim());
  }
  return result.data;
}
