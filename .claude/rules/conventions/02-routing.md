---
paths:
  - "apps/**"
---

## 2. Routing

This file is §2 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

2.1 App Router **only**.

2.2 Keep `'use client'` on the interactive leaf, not on a layout or a page that can stay on the server. The `no-client-directive-in-route-file` Biome plugin gates it ([Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)).

2.3 When a server page hands data to an interactive subtree, split `page.tsx` (server) + `client.tsx` (client).

2.4 [`params` and `searchParams` are async](https://nextjs.org/docs/app/api-reference/file-conventions/page). Type them with the generated `PageProps` helper.

2.5 Each page has a title of its own. The tabs and the history of the browser show the title, and a screen reader announces it (WCAG 2.4.2). The root layout of each app sets its `title` with `appTitle` from `shared/pages`. The home page then shows the name of the app, and each other page puts its title before the name, as in `Users | Admin`. Each page below the home page exports a `metadata` or a `generateMetadata` with its title. An auth page re-exports the `metadata` of its page in `shared/auth`. `app-page-title-boundary.test.ts` holds the rule.
