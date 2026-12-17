// The Hono app behind /api/* (the web app) and /mcp (agents). Pages are served by TanStack Start
// (see src/server.ts).
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

import { AppError } from "./errors";
import type { ApiEnv } from "./hono-types";
import { installMiddleware } from "./middleware";
import { registerAlignmentRoutes } from "./routes/alignment-routes";
import { registerAnnotationRoutes } from "./routes/annotation-routes";
import { registerAssetRoutes } from "./routes/asset-routes";
import { registerAuthRoutes } from "./routes/auth-routes";
import { registerMcpRoute } from "./routes/mcp-route";
import { registerMediaRoutes } from "./routes/media-routes";
import { registerProjectRoutes } from "./routes/project-routes";
import { registerTokenRoutes } from "./routes/token-routes";
import { registerUploadRoutes } from "./routes/upload-routes";

const apiApp = new Hono<ApiEnv>();

installMiddleware(apiApp);

registerAuthRoutes(apiApp);
registerTokenRoutes(apiApp);
registerProjectRoutes(apiApp);
registerAssetRoutes(apiApp);
registerAlignmentRoutes(apiApp);
registerAnnotationRoutes(apiApp);
registerMediaRoutes(apiApp);
registerUploadRoutes(apiApp);
registerMcpRoute(apiApp);

// Anything else under /api is a JSON 404, not the web app's HTML.
apiApp.all("/api/*", (context) => context.json({ error: "not found" }, 404));

apiApp.onError((error, context) => {
  if (error instanceof AppError) {
    return context.json({ error: error.message }, error.status);
  }
  if (error instanceof HTTPException) {
    return error.getResponse();
  }
  console.error(error);
  return context.json({ error: "Something went wrong." }, 500);
});

export default apiApp;
