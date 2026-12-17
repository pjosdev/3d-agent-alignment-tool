# Align

[Open Align](https://align.pjos.dev) to organise 3D assets, add reference images and review annotations with your own agent. Create a project and an asset, add a view, then ask your agent to annotate it. You decide which statements to accept or reject.

Open **Agents → New agent token**. The token can read your projects, add assets, annotate and reply. Only you can decide an annotation. Images are sent at original resolution with box coordinates.

## Connect an agent

Use a Streamable HTTP MCP client with `https://align.pjos.dev/mcp` and an `Authorization: Bearer <token>` header. Save the token when it is shown and revoke it in the same screen when finished. Keep tokens out of Git. The app does not call a model. Your agent provider may charge for its own usage.

## Run locally

Install Bun, then run these commands from the repository root. Wrangler uses local D1 and R2 emulation for development. Register an email address and password on the local site.

```sh
bun install --frozen-lockfile
bun run cf-typegen
bun run db:migrate:local
bun run dev
```

Run `bun run test` from the repository root. Run `bun run typecheck` and `bun run build` from the directory containing the web app’s Wrangler configuration.

## Self-hosting

Create your own Cloudflare D1 database and R2 bucket. Update the Worker name, database name, placeholder database ID, bucket name and rate limit namespace IDs in `wrangler.jsonc`. Apply migrations with `bunx wrangler d1 migrations apply <database-name> --remote --config wrangler.jsonc` before running `bun run deploy`. Review usage and pricing on your own account.

Signup requires an email address. There is no email verification or password reset. Existing usernames still work for sign-in. The default upload budget is cumulative, 128 MiB per account and 2 GiB across the deployment. Each file counts for at least 64 KiB. Deleting files does not return the allowance. These limits do not cap all hosting costs.

## License

[MIT](LICENSE)
