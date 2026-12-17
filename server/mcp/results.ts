// What every group of tools shares.

// Adds something without changing what is already there. Codex asks before any tool that doesn't say so.
export const ADDS_ONLY = { destructiveHint: false, openWorldHint: false };

export function jsonResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}
