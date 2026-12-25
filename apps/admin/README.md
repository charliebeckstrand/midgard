# admin

## 1. Quick start

```sh
pnpm install
pnpm --filter admin dev
```

The app does not deploy.
[`.do/app.yaml`](../../.do/app.yaml) has no `admin` component, so a push to `main` does not build it.
To deploy it, add an `admin` service, the `admin.ivoryimage.dev` domain, and its ingress rule, as for `places`.

## 2. Commands

| Goal | Command |
|---|---|
| Dev (Turbopack) | `pnpm --filter admin dev` |
| Build | `pnpm --filter admin build` |
| Start (production) | `pnpm --filter admin start` |
| Typecheck | `pnpm --filter admin check-types` |

## 3. Layout

| Path | Role |
|---|---|
| `app/(signed-in)/` | Pages of each signed-in user. `requireSession` in its layout sends everyone else to `/login`. The layout picks the chrome by the role: an admin gets the sidebar, and each other user gets a header. The chrome stays mounted between the pages of the group, and when the second step passes. |
| `app/(signed-in)/(dashboard)/*` | Admin-only product surface (dashboard, security, users). `requireAdmin` in its layout sends a signed-in user that is not an admin to `/account`, and an admin without the second step to `/login`. |
| `app/(signed-in)/account/` | Account page of each signed-in user: two-step sign-in (emailed codes, which a user can turn on and an admin always has, passkeys, an authenticator app, and recovery codes), the connected GitHub and Google accounts, and the recent activity. The account menu of the chrome holds sign-out. On a phone, the navigation drawer of an admin shows the items of that menu. |
| `app/components/page-header/` | The top of each signed-in page: the title and the breadcrumb. |
| `app/components/section-card/` | A section of a signed-in page: a card with a second-level title. A page and its loading state give the same cards. |
| `app/login/` | Page of the sign-in and of the second step. The sign-in shows a button for each GitHub or Google sign-in that the gateway has set up. After a sign-in, the page emails an admin a code and asks for it, so no admin page renders before the second step. A user that turned on emailed codes gives the second step here too. The page sends a signed-in user that is not an admin to `/account`, and an admin that passed the second step before to `/`. A user that passes it on this page goes to the page that needed the sign-in, else to `/`. The admin app has no register or forgot-password page. |
| `app/<segment>/client.tsx` | Interactive client subtree split from the segment's server `page.tsx` ([CONVENTIONS](../../CONVENTIONS.md) §2.3). |
| `app/providers.tsx` | Top-level React Context providers. |
| `proxy.ts` | Session gate. It re-exports [`auth/proxy`](../../packages/auth/README.md). Its `matcher` skips only the static assets, and the proxy lets `/auth/*` continue without a session. |

## 4. Environment

Copy [`.env.example`](.env.example) to `.env.local` for development.
The root [README.md](../../README.md) §5 gives the variables of the gateway and their value in each environment.
See [CONVENTIONS](../../CONVENTIONS.md) §11.

## 5. Dependencies

Consumes the design system ([`ui`](../../packages/ui/README.md)), the auth pages and the global stylesheet ([`shared`](../../packages/shared/README.md)), and the auth library ([`auth`](../../packages/auth/README.md)).

---

**See also:** [`../../README.md`](../../README.md), [`../../CONVENTIONS.md`](../../CONVENTIONS.md).
