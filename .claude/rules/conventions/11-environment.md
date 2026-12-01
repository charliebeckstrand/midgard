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

This file is §11 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

11.1 [`NEXT_PUBLIC_*`](https://nextjs.org/docs/pages/guides/environment-variables) is client, else server-only. Confine raw `process.env` reads to a config edge. Today two files read it. `env.ts` in the `auth` package reads `BIFROST_URL` and `CLIENT_IP_SECRET`. `server/env.ts` in `shared` reads `PORT`, `HOSTNAME`, and `KEEP_ALIVE_TIMEOUT` for the server of each app image. Other code reaches env through them. Biome's `noProcessEnv` pins it in `apps`, `auth`, and `shared`; `ui` keeps its `NODE_ENV` checks for development warnings.

11.2 New variables get an `.env.example` entry and a typed declaration in the env config.

11.3 The supported browser floor is [`.browserslistrc`](../../../.browserslistrc), and the stylesheet sets it: Tailwind 4 needs Chrome 111, Firefox 128, and Safari 16.4. That floor also covers the ES2023 change-by-copy array methods. A build target does not enforce it: esbuild and SWC downlevel syntax, never instance methods, so a method the floor doesn't cover ships and throws. Reaching below the floor costs a polyfill, not a config change. `lib: ["ES2023"]` stops a newer ECMAScript built-in at type-check; the [`no-api-above-browser-floor`](../../../.biome/plugins/no-api-above-browser-floor.grit) Biome plugin stops a call that the type-check passes, such as a DOM API.
