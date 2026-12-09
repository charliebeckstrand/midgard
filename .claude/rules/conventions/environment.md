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

11.3 [`.browserslistrc`](../../../.browserslistrc) gives two tiers of browser support.
The floor is the top of the file: each behavior works there, such as focus, dismissal, the keyboard, announcements, and data.
The enhanced tier is its `[enhanced]` section: there the page also looks and moves as designed.
A cosmetic feature (sizing, paint, motion, or a polish of placement) needs only the enhanced tier, and ships CSS only.
A behavior feature needs the floor, or a fallback.
A build target does not enforce the floor, so a call above the floor fails at type-check (`lib: ["ES2023"]`) or in `no-api-above-browser-floor`.
Each fallback carries `@fallback <web-features id> until <tier>`, or `@fallback bug <note> until <tier>` for a bug of an engine.
`fallback-ledger-boundary.test.ts` fails when the tier of a tag supports its feature, and when a known shape of a fallback has no tag.
When a tier rises, delete each fallback that the test names, and review each bug tag of that tier.
