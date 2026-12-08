---
paths:
  - "apps/**"
  - "packages/{auth,shared}/**"
  - "packages/ui/src/**"
  - "packages/ui/styles/**"
  - "**/.env*"
  - ".browserslistrc"
---

## 11. Environment

11.1 [`NEXT_PUBLIC_*`](https://nextjs.org/docs/pages/guides/environment-variables) is client, else server-only.
Confine raw `process.env` reads to a config edge: `env.ts` in `auth` and `server/env.ts` in `shared` (`noProcessEnv`).

11.2 New variables get an `.env.example` entry and a typed declaration in the env config.

11.3 The supported browser floor is [`.browserslistrc`](../../../.browserslistrc).
A build target does not enforce it, so a call above the floor fails at type-check (`lib: ["ES2023"]`) or in `no-api-above-browser-floor`.
