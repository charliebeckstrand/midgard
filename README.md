# midgard

## 1. Quick start

This repository pins pnpm 12 in the `packageManager` field.
Install pnpm 12 on your machine before you start.

```sh
npm install --global pnpm@12
pnpm install
pnpm dev
```

An older global pnpm delegates to pnpm 12 through its tools cache.
Turbo cannot start the launcher at that path, so the pre-push hook fails.
A global pnpm 12 avoids the delegation and the failure.

`pnpm dev` launches [`hlidskjalf`](https://www.npmjs.com/package/hlidskjalf), a terminal UI for monitoring the Turborepo dev tasks.

## 2. Commands

| Goal | Command |
|---|---|
| Build | `pnpm build` |
| Dev | `pnpm dev` |
| Typecheck | `pnpm check-types` |
| Lint | `pnpm lint` |
| Lint and fix | `pnpm lint:fix` |
| Tests | `pnpm test` |
| The pre-push gate: Biome, typecheck, the tests that the branch changes, the workspace tests, and Knip | `pnpm check` |

## 3. Workspaces

| Path | Role |
|---|---|
| [`apps/admin`](apps/admin/README.md) | Next.js admin app (App Router, Turbopack). |
| [`apps/places`](apps/places/README.md) | Next.js map of the places you have been (App Router, Turbopack). |
| [`apps/picks`](apps/picks/README.md) | Next.js picks of the NFL winners, week by week (App Router, Turbopack). |
| [`apps/elections`](apps/elections/README.md) | Next.js election results by state, district, and county, from civicAPI (App Router, Turbopack). |
| [`apps/numbers`](apps/numbers/README.md) | Next.js number game: put 20 random numbers in ascending order (App Router, Turbopack). |
| [`apps/vinyl`](apps/vinyl/README.md) | Next.js vinyl record collection (App Router, Turbopack). |
| [`packages/ui`](packages/ui/README.md) | Design system: components, modules, primitives, hooks, providers, and recipes, with its docs site. |
| [`packages/auth`](packages/auth/README.md) | Gateway access on the server: the typed `bifrost` client, the session reads, the Next config with the gateway rewrites, and the session proxy. |
| [`packages/shared`](packages/shared/README.md) | Cross-app auth UI, the error and 404 pages, the types of the Mimir API, the global stylesheet, and the server of the app images. |
| [`tools/diagram`](tools/diagram/render.mjs) | Dev tool: renders Mermaid files to PNG for the `diagram` skill. No app or package depends on a workspace in `tools/`, so `turbo prune` keeps it out of each app image. |

## 4. Stack

| Layer | Tool |
|---|---|
| Library | [React](https://react.dev) |
| Framework | [Next.js](https://nextjs.org/docs/app) |
| CSS | [Tailwind CSS](https://tailwindcss.com/docs) |
| Design system | [UI](packages/ui) |
| Testing | [Vitest](https://vitest.dev) |
| Build | [Turborepo](https://turborepo.dev/docs) |
| Formatter / linter | [Biome](https://biomejs.dev) |
| Git hooks | [Lefthook](https://lefthook.dev) |
| CI | [GitHub Actions](https://docs.github.com/actions) |
| Package manager | [pnpm](https://pnpm.io) |

The design system has its own hub, [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md).

## 5. Gateway

Each app except elections and vinyl gets auth and API responses from the bifrost gateway.
The elections app is public, and the vinyl app signs its users in with Discogs, so they have no gateway, no `withAuth`, and no proxy.
Sign-in is optional in the numbers app, so its proxy gates no route.
[`withAuth`](packages/auth/README.md) rewrites the same-origin `/auth/*` paths to the gateway, and the `/api/*` paths with `gatewayApi: true`.
The typed `bifrost` client fetches from the gateway.
The types come from the OpenAPI spec that the gateway commits (`pnpm --filter auth openapi`).
[`packages/auth/src/env.ts`](packages/auth/src/env.ts) reads the origin from `BIFROST_URL`, and no other file reads it.

| Environment | `BIFROST_URL` |
|---|---|
| Development | Not set. The value defaults to `http://localhost:4000`. |
| Production | `https://auth.ivoryimage.dev`. The gateway serves `/auth/*` and `/api/*` at the root of that origin. |

`next build` writes the value into the rewrites, so set it for the build and for the server.
In production, a build or a server start without it fails.

The gateway rate-limits sign-in and register by client address.
On App Platform, each hop writes its own address into `do-connecting-ip`, so the gateway sees the address of the app.
The proxy of each app behind the gateway, and each server-side client of the gateway (`createGatewayClient`), send the address of the browser in `x-client-ip`, and sign the request with `APP_SIGNING_KEY` in `x-app-signature`.
The gateway uses that address only from a valid signature.
In production, it refuses a request with no signature, except its public reads, which `publicBifrost` calls at build time with no key.
The contract file of asgard, [`.claude/docs/midgard.md`](https://github.com/charliebeckstrand/asgard/blob/main/.claude/docs/midgard.md), gives the form of the signature.
Set the same value in the `APP_SIGNING_KEY` repository secret of midgard and of asgard.
In production, such an app without the key fails each request, and its health check stops the deploy.

## 6. Deploy

Each push to `main` runs [`deploy.yml`](.github/workflows/deploy.yml).
It runs CI, then applies the App Platform spec in [`.do/app.yaml`](.do/app.yaml).
The spec holds one app, `midgard`, with one component for each subdomain:

| Subdomain | Component | Build |
|---|---|---|
| `places.ivoryimage.dev` | `apps/places` | [`Dockerfile`](Dockerfile), with `APP=places` |
| `elections.ivoryimage.dev` | `apps/elections` | [`Dockerfile`](Dockerfile), with `APP=elections` |
| `numbers.ivoryimage.dev` | `apps/numbers` | [`Dockerfile`](Dockerfile), with `APP=numbers` |
| `vinyl.ivoryimage.dev` | `apps/vinyl` | [`Dockerfile`](Dockerfile), with `APP=vinyl` |
| `ui.ivoryimage.dev` | The docs site of `ui`, served in the language of the reader | [`Dockerfile.docs`](Dockerfile.docs) |

`apps/admin` and `apps/picks` have no component, so a push does not deploy them.

The Next apps build with `output: 'standalone'`.
To build one image locally:

```sh
docker build --build-arg APP=admin --build-arg BIFROST_URL=https://auth.ivoryimage.dev .
docker build --file Dockerfile.docs .
```

To examine a pull request before it merges, add the `preview` label to it.
The [`Preview`](.github/workflows/preview.yml) workflow then writes a comment with a checkbox for the docs site and for each folder of `apps/`.
It ticks each app whose files the pull request changes, and the docs site for a change to `packages/ui`.
A change to `auth` or `shared` ticks no app.
Tick an app to start its preview, and clear the box to stop it.

The workflow builds each ticked app from the branch with the same image as production, and runs it on the runner for 60 minutes.
A comment on the pull request gives a temporary `trycloudflare.com` address for each one.
A push to the pull request starts each ticked app again, and the removal of the label stops them all.
The label goes when the time of the last preview ends, and a new tick puts it back.
The preview has no sign-in, because the gateway trusts only the origins of production.
Thus an app with the gate of `auth`, such as `places`, shows little more than the sign-in page, and the picker says so.
`numbers` shows only the pages that need no session, and `vinyl` shows only its sign-in page.
The preview uses no secret, and it reads no production data.

The DigitalOcean MCP server in [`.mcp.json`](.mcp.json) reads the state and the logs of the app.
It is off by default, because it needs a DigitalOcean token, which a machine or a cloud session can lack.
To use it, set `DIGITALOCEAN_API_TOKEN`, then approve the server when Claude Code asks, or turn it on in `/mcp`.
The deny rules in [`.claude/settings.json`](.claude/settings.json) block the tools that change the app (CLAUDE.md §4.3).

---

**See also:** [CLAUDE.md](CLAUDE.md), [CONVENTIONS.md](CONVENTIONS.md), [STE.md](STE.md).
