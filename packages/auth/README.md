# auth

Auth library: config, proxy helpers, and session accessors.

## 0. Prerequisites

Peer-compatible with Next 16.3.3 or a later 16.x, and React 19.2 or a later 19.x.

## 1. Exports

| Path | Purpose |
|---|---|
| `auth` | Server-side gateway access. `bifrost` is the typed client of the gateway, which forwards the session cookies and the browser address. `createGatewayClient` makes the same client for the spec of a service that the gateway forwards to, and `GatewayClient` is its type. `getSession` throws a `GatewayError` when the gateway fails, and so does the read of `requireGateway`. `getSession` gives nothing for a session that waits for its second step. `getPendingSession` gives that session, and `getFactors` gives the second factors that the sign-in page asks with. `requireSession` gives the session, or goes to `/login` with the path to open after the sign-in, if any. `requireAdmin` gives an admin session that passed the second step. `getSignInProviders` gives the GitHub and Google sign-in that the gateway has set up, and `getTurnstileSiteKey` gives the Turnstile key of the register page. Both are `"use cache"` reads that send no cookies. The types are `Session`, `Factors`, `User`, `Role`, and `SignInProvider`, and `Paths` and `Schema` give the types of the gateway API, from `src/openapi.d.ts`. |
| `auth/app-config` | `appConfig`, the Next config that each app shares, which sends `securityHeaders` on every path, and `securityHeaders`. It reads no environment, so an app with no sign-in uses it with no `BIFROST_URL`. |
| `auth/config` | `withAuth`, which wraps a Next config with the gateway rewrites, `appConfig`, the Next config that each app shares, and `securityHeaders`. `withAuth` rewrites `/auth/*`, and `/api/*` with `gatewayApi: true`. |
| `auth/proxy` | `proxy`, the session gate that the `proxy.ts` of an app exports, and `forwardClientIp`, the proxy of an app with no gate. Both send the browser address to the gateway and sign the request. |

## 2. Commands

| Goal | Command |
|---|---|
| Build | `pnpm --filter auth build` |
| Watch build | `pnpm --filter auth dev` |
| Test | `pnpm --filter auth test` |
| Generate the gateway types | `pnpm --filter auth openapi` |

## 3. Consumers

[`apps/admin`](../../apps/admin/README.md), [`apps/places`](../../apps/places/README.md), [`apps/picks`](../../apps/picks/README.md), [`apps/elections`](../../apps/elections/README.md), [`apps/numbers`](../../apps/numbers/README.md), [`apps/vinyl`](../../apps/vinyl/README.md), and [`shared`](../shared/README.md) use this package.
`shared` takes its types, and the reads of its account page.
`elections` and `vinyl` take only `auth/app-config`.

---

**See also:** [`../../README.md`](../../README.md), [`../../CONVENTIONS.md`](../../CONVENTIONS.md).
