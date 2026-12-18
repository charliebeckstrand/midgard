---
paths:
  - "apps/**"
  - "packages/{auth,shared}/**"
---

## 6. State & data

6.1 No global state library.
Cross-cutting state is React Context, which `AppProviders` from `shared/providers` provides (`noRestrictedImports`).

6.2 Server data is fetched in Server Components or `'use server'`, which forward the session cookie and resolve the gateway origin.

6.3 Client fetches hit same-origin `/api/*` or `/auth/*` paths, and never call the gateway or handle tokens directly (`no-client-gateway-access`).
A file upload is the one exception: it goes to a signed address that the client gets through `/api/*`.
The TSDoc of `auth/config` and `auth/proxy` gives the rewrites and the session gate.

6.4 A client request to `/api/*` goes through TanStack Query, with the requests in `<feature>-api.ts` and the keys and hooks in `<feature>-queries.ts`.
Seed a query from a server page with `seed` and `seededQuery` (`shared/queries`), not a plain `initialData`.
A mutation writes its result into the cache with `setQueryData`.

6.5 [asgard `.claude/docs/midgard.md`](https://github.com/charliebeckstrand/asgard/blob/main/.claude/docs/midgard.md) is the one record of the contract between Midgard and asgard.
Read it before you change a call to bifrost.
When the contract changes, update that file in asgard.
