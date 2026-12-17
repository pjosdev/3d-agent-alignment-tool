// The MCP endpoint (Streamable HTTP, no sessions). Connect with:
//   claude mcp add --transport http align https://<host>/mcp --header "Authorization: Bearer <token>"
import { createMcpHandler } from "@modelcontextprotocol/server";

import type { ApiApp } from "../hono-types";
import { buildMcpServer } from "../mcp/mcp-server";

export function registerMcpRoute(app: ApiApp) {
  app.all("/mcp", (context) => {
    const agentName = context.get("agentName");
    const origin = new URL(context.req.url).origin;
    const handler = createMcpHandler(() => buildMcpServer(context.env, agentName, origin), {
      responseMode: "json",
    });
    return handler.fetch(context.req.raw);
  });
}
