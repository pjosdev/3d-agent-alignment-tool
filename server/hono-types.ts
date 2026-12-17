import type { Context, Hono } from "hono";

import type { SignedInUser } from "./auth";
import type { Env } from "./db";

/** Who is making the request: a person on /api/*, an agent on /mcp. */
export type ApiVariables = { user: SignedInUser; agentName: string };

export type ApiEnv = { Bindings: Env; Variables: ApiVariables };
export type ApiApp = Hono<ApiEnv>;
export type ApiContext = Context<ApiEnv>;
