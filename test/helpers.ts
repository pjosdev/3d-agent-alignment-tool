import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
// Calling the app the way the web app (session cookie) and agents (MCP with a token) do.
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";

import apiApp from "../server/api-app";
import type { Env } from "../server/db";
import { hashPassword } from "../server/password";

export const ORIGIN = "https://align.test";
export const TEST_EMAIL = "you@align.test";
export const TEST_PASSWORD = "a long test password";

/** A plain 40x20 PNG. */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGM4UWEzIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANL1o70iON74AAAAAElFTkSuQmCC";

export function testImage(name = "front.png") {
  const bytes = Uint8Array.from(atob(PNG_BASE64), (character) => character.charCodeAt(0));
  return new File([bytes], name, { type: "image/png" });
}

export async function sendRequest(request: Request) {
  const executionContext = createExecutionContext();
  const response = await apiApp.fetch(request, env as unknown as Env, executionContext);
  await waitOnExecutionContext(executionContext);
  return response;
}

type RequestOptions = {
  method?: string;
  json?: unknown;
  form?: Record<string, string | File>;
  cookie?: string;
  token?: string;
  /** Who is calling, as Cloudflare reports it. */
  ipAddress?: string;
};

export function call(path: string, options: RequestOptions = {}) {
  const headers = new Headers({ Origin: ORIGIN });
  let body: BodyInit | undefined;
  if (options.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.json);
  }
  if (options.form) {
    const formData = new FormData();
    for (const [fieldName, value] of Object.entries(options.form)) {
      formData.set(fieldName, value);
    }
    body = formData;
  }
  if (options.cookie) {
    headers.set("Cookie", options.cookie);
  }
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  if (options.ipAddress) {
    headers.set("cf-connecting-ip", options.ipAddress);
  }
  let method = options.method;
  if (!method) {
    method = body === undefined ? "GET" : "POST";
  }
  return sendRequest(new Request(`${ORIGIN}${path}`, { method, headers, body }));
}

/** An account made the way `bun run set-password` makes it, signed in. */
export async function signIn() {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind("user-1", TEST_EMAIL, await hashPassword(TEST_PASSWORD), Date.now())
    .run();
  const response = await call("/api/auth/login", {
    json: { email: TEST_EMAIL, password: TEST_PASSWORD },
  });
  const cookie = response.headers.get("Set-Cookie")?.split(";")[0];
  if (!cookie) {
    throw new Error("Sign in failed");
  }
  return cookie;
}

export async function connectAgent(cookie: string, name = "test-agent") {
  const tokenResponse = await call("/api/agent-tokens", { cookie, json: { name } });
  const { token } = (await tokenResponse.json()) as { token: string };
  const client = new Client({ name, version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
    fetch: (url, init) => sendRequest(new Request(url, init)),
  });
  await client.connect(transport);
  return { client, token };
}

type ToolContent = { type: string; text?: string; data?: string; mimeType?: string };

export async function useTool(client: Client, name: string, toolArguments: object) {
  const result = await client.callTool({
    name,
    arguments: toolArguments as Record<string, unknown>,
  });
  const content = result.content as ToolContent[];
  return { isError: result.isError === true, content, text: content[0]?.text ?? "" };
}
