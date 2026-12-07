## Development

Package manager: always use `pnpm`.

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

After changing bindings or configuration in `wrangler.jsonc`, regenerate Cloudflare Worker types:

```
pnpm generate-types
```

## Secrets, Environments & CI/CD

- **Single Source of Truth:** Environment variables and secrets are managed in **Doppler** (separate configs for `dev`, `staging`, and `production`).
- **Local development:** Run commands via `doppler run -- pnpm ...` or sync secrets to gitignored `.dev.vars` for the local `workerd` runtime (`astro dev`, `astro preview`). Never commit `.env` or `.dev.vars`.
- **Cloudflare Workers:** Production and staging secrets are synced from Doppler to Cloudflare Workers (or managed via `wrangler secret`). Non-secret vars live in `wrangler.jsonc` under `env.staging` / `env.production`.
- **Build-time environment selection (Astro 6/7+):** Always select the target environment at build time via `CLOUDFLARE_ENV=staging pnpm build` or `CLOUDFLARE_ENV=production pnpm build` before `wrangler deploy`.
- **CI/CD:** GitHub Actions runs checks (`pnpm check`), builds with Doppler public vars, and deploys via Wrangler.
- **Coding standards — styling:** Prefer scoped `<style>` inside `.astro` components and keep CSS Modules (`*.module.css`) for interactive React (`.tsx`) islands.

## Project Stack & Versions

- Before writing code or suggesting APIs, check `package.json` for the exact installed versions of `astro`, `@astrojs/cloudflare`, `@astrojs/react`, `react`, and `wrangler`.
- Check `astro.config.mjs`, `wrangler.jsonc`, and `tsconfig.json` for active integrations, adapter settings, and TypeScript configuration.
- Doppler is being used in this project for env.

## Documentation & API Verification

AI models may rely on outdated patterns. Always verify current APIs against official documentation and live project tools before implementing or modifying features.

### Available MCP Connections

Remember to use the active MCP servers for this project:

- **Astro (`astro-docs` MCP):** Use `search_astro_docs` before working with features that change frequently or were introduced recently, especially Content Collections, Actions, Sessions, middleware, `@astrojs/cloudflare`, `@astrojs/react`, and anything previously marked `experimental`.
- **Cloudflare (`cloudflare_cloudflare` MCP):** Use Cloudflare docs/search and platform tools when configuring Workers bindings, Wrangler, D1, or runtime APIs.
- **Supabase (`supabase_mcp` MCP):** Use Supabase MCP tools for database schema, migrations, SQL queries, Edge Functions, logs, and Supabase docs.
- **Directus (`directus` MCP):** Use Directus MCP tools to inspect collections, schema, items, and flows on the CMS instance.
- **Mapbox (`mapbox-docs` MCP):** Use `search_mapbox_docs_tool`, `get_document_tool`, and `batch_get_documents_tool` when working with Mapbox APIs, GL JS, styles, or tokens.
- **Other libraries:** Check up-to-date docs (e.g., via `context7` MCP) when in doubt.

## Coding Standards

- Prefer `.astro` components by default; use React (`.tsx`) only for interactive islands with an explicit `client:*` directive.
- Follow strict TypeScript (`astro/tsconfigs/strict` + `react-jsx`).

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
