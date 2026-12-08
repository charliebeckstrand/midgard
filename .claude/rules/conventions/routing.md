---
paths:
  - "apps/**"
---

## 2. Routing

2.1 App Router **only**.

2.2 Keep `'use client'` on the interactive leaf, not on a layout or a page that can stay on the server (`no-client-directive-in-route-file`).

2.3 When a server page hands data to an interactive subtree, split `page.tsx` (server) + `client.tsx` (client).

2.4 [`params` and `searchParams` are async](https://nextjs.org/docs/app/api-reference/file-conventions/page).
Type them with the generated `PageProps` helper.

2.5 Each page has a title of its own, as in `Users | Admin` (WCAG 2.4.2, `app-page-title-boundary.test.ts`).
