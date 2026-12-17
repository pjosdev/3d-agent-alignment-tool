import { z } from "zod";

import { nameSchema, noteSchema, webAddressSchema } from "../inputs";

export const contextFieldsSchema = z.object({
  title: nameSchema,
  note: noteSchema.default(""),
  // An empty box in the form means no link.
  url: z
    .union([webAddressSchema, z.literal("")])
    .optional()
    .transform((url) => url || null),
});
