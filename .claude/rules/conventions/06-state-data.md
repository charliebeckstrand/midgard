---
paths:
  - "apps/**"
  - "packages/{auth,shared}/**"
---

## 6. State & data

This file is §6 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

6.1 No global state library. Cross-cutting state is React Context, which the root layout of each app provides (`AppProviders` from `shared/providers`). Biome's `noRestrictedImports` keeps the common ones out of `apps`.

6.2 Server data is fetched in Server Components or `'use server'`. They forward the session cookie of the request and resolve the gateway origin server-side.

6.3 Client fetches hit same-origin `/api/*` or `/auth/*` paths. They never call the gateway or handle tokens directly. In an app wrapped in `withAuth`, both prefixes rewrite to the gateway. The rewrites are in the `fallback` phase, so a route handler of the app serves its own path first. The `proxy.ts` of the app gates `/api/*` by the session cookie and leaves `/auth/*` open, because sign-in and register run before a session exists. Sign-in is optional in the numbers app, so its proxy gates no route, and an API route that needs a session answers `401` without one. A file upload is the one fetch to another origin. The client gets a signed address from a service through `/api/*`, and sends the file to that address, not through the gateway.

The `no-client-gateway-access` Biome plugin gates the rule. It also keeps a runtime `auth` import out of a `'use client'` module.

6.4 A client request to `/api/*` goes through TanStack Query. A `<feature>-api.ts` file holds the requests, and a `<feature>-queries.ts` file holds the query keys and the `use<Thing>()` hooks. When a server page fetches the data first, wrap its read in `seed`, and spread `seededQuery` of it into the query (`shared/queries`). Do not give it as a plain `initialData`, which fills only an empty entry. The exception is data that does not change while the app runs, with a `staleTime` of `Infinity`, such as the county shapes of Elections. A copy of that data from an earlier read is the same data, and other readers share its entry. A plain `initialData` is therefore correct. The `gcTime` of `0` of `seededQuery` drops the shared entry. A mutation writes its result into the cache with `setQueryData`.
