# shared

Cross-app auth UI, the account page, the trail of a page or a drawer, the error and 404 pages, the types of the Mimir API, the global stylesheet, and the server of the app images.

## 0. Prerequisites

Peer-compatible with Next 16.3.3 or a later 16.x, and React 19.2 or a later 19.x.

## 1. Exports

The apps compile this package from its source, as they do `ui`.
The one build step is the server of the app images (§2).

| Path | Purpose |
|---|---|
| `shared/auth` | Auth UI: `LoginPage` (with `factors`, it asks for the second step in place of the sign-in; it opens the page of `?next=` after the sign-in, else `/`), `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`, the user menu items `VerifyEmailMenuItem`, `AccountMenuItem` (with the email of the user below its label), and `SignOutMenuItem`, `signOut` for a sign-out control that is not in a menu, and `SecondStepDialog` with `ensureSecondStep` and `ensureRecentSignIn`. When a request needs the second step, or a sign-in from the last ten minutes, the dialog asks for the proof, and `bifrost` sends the request again. `bifrost` is the typed client of the gateway in the browser, and `unwrap` throws a `RequestError` with the status for a status that is not OK. The Mimir clients resolve through `unwrap` too. `sendVerificationEmail`, `oauthStartPath`, and `signInProviderNames` are the account helpers of the apps. `useSendVerification` sends the verification link for a control of an app, and gives the sent and failed labels of `VerifyEmailMenuItem`. The `metadata` of each auth page (`loginMetadata`, `registerMetadata`, `forgotPasswordMetadata`, `resetPasswordMetadata`, `verifyEmailMetadata`) gives its title, and the `page.tsx` of the route re-exports it. The requests go to the same-origin `/auth/*` and `/api/*` paths. `withAuth` rewrites `/auth/*` to the gateway, and `/api/*` with `gatewayApi: true`. |
| `shared/account` | The parts of the account page that an app composes. `AccountFrame` is the frame of the page in an app with no chrome around its pages: the link back to the app, and the `SecondStepDialog`. `ActivityTable` and `SectionCard` also serve the user pages of admin. |
| `shared/account/page` | `AccountPage`, the server page that each app with a sign-in shows at `/account`, and its `accountMetadata`. The Profile tab has the name and the email of the user, with one dialog that edits both, and the download and the deletion of the account. The Security tab has the password, which a user with a passkey can remove, the two-factor authentication with the names of the passkeys, the connected accounts, the sign-out everywhere else, and the recent activity. `?tab=security` opens that tab. With `connect`, the user can connect a GitHub or Google account, for an app whose sign-in page shows the providers. Without it, the page shows only the accounts that are already connected. The entry reads the gateway through `auth`, so a client module cannot import it. |
| `shared/providers` | `AppProviders`: `AppearanceProvider`, `UIProvider` with the `Link` of Next, `LocaleProvider`, and one `QueryClient`. The apps render in `en`, and the settings have no Language picker. The provider gives the catalogs of shared to the messages, over the catalogs of ui. A query stays fresh for 30 seconds, so a seeded read does not load again at hydration. A write with `setQueryData` to an entry with a fetch in flight restarts the fetch, so an older answer never hides the change. The app can give a `dateFormat`. The root layout of the app renders it in `<body>`, and `<html>` has `suppressHydrationWarning`, because the server of the app writes the stored settings on it. An empty `template` marks the end of its markup, and a render-blocking `link` with `rel="expect"` names the mark. Thus the first paint shows the whole shell, not half of it. Before the mark, one inline script restores the scroll of a page that loads again, because WebKit does so only after the paint (CONVENTIONS §3.13). A query or a mutation that fails with a `401` goes to `/login`, and the sign-in brings the user back to the page. On a page without a `SecondStepDialog`, so does a session that waits for its second step. A session that ended after too many wrong tries goes to `/login?expired=true`. A query that the gateway refuses fails at once, and any other failed query tries again. Any other failed mutation shows its error in a toast, unless its `meta` sets `inlineError` because the page shows the error in place. `latestError` gives the error of the mutation that started last, for a card that runs several mutations. |
| `shared/mimir` | The `paths` and `components` types of the Mimir API, in asgard, from `src/mimir/openapi.d.ts`. The places, the picks, and the numbers apps type their Mimir clients from it. `createMimirClient` makes the client in the browser, and `unwrap` from `shared/auth` reads its result. |
| `shared/env` | `discogsToken`, the token of the Discogs account from `DISCOGS_TOKEN`, for the server of the vinyl app. `readServerEnv` and `writeNextEnv` serve the image of an app (§2), and `isDevServer` serves `/api/build`. |
| `shared/queries` | `seed` marks the read of a server page with the time of the read, and `seededQuery` puts that read into a client query. The query keeps the entry only while its page is open, so a revisit shows the newer read of the server and does not fetch again. Back to a page that the router kept shows the last data of its entry, with each edit. `PHOTO_REFRESH` is the time between two reads of a list with photos, so the address of a photo does not expire on an open page. |
| `shared/refresh` | The refresh of a page, in place. `LiveRefresh` renders the page again on the server each minute while its `live` prop holds, or after its `startsAt` time. A hidden tab skips the refresh, and a tab that comes back after a minute or more refreshes at once. Each refresh starts only when `/api/build` gives the build of the page, because Next reloads the whole page otherwise. `useBuildWatch` reads the build each minute, and gives `true` after a deploy. The picks app renders `LiveRefresh` on a week in play, and the elections app uses only `useBuildWatch`. |
| `shared/refresh/build` | The `GET` handler of `/api/build`, which gives the build of the server. `next dev` has no build, so there the handler gives a fixed text. Each app that renders `LiveRefresh` or calls `useBuildWatch` serves it. |
| `shared/link-secrets` | `takeLinkSecrets` moves each secret param of an emailed link, such as `?token=`, out of the address and into memory. The `instrumentation-client.ts` of each app with a link page calls it before the page hydrates, so the App Router, the history, and the referrers never hold the secret. `getLinkSecret` gives the value to an event handler. The list of secret params is in `src/link-secrets/index.ts`. A page that an email links to is not in the `(guest)` group of an app, because a reader with a session can open the link (`emailed-page-boundary.test.ts`). |
| `shared/in-place-click` | `inPlaceClick` makes the `onClick` of a link that acts in place, such as a crumb of a drawer. A plain click calls the action of the app. A click with a modifier goes to the address of the link, as in a new tab. `Trail`, places, elections, numbers, and vinyl use it. |
| `shared/trail` | `Trail`, a breadcrumb that is the title of a page or a drawer and also the way back. A trail that does not fit gives way from the left. `menu` gives the last step a menu, such as the folders of vinyl, and a phone then shows only that step. The `count` of a step stays whole after a label that clips. Places and vinyl use it. `TrailMenu` is the button of that step, and elections uses it in the trail of its result. |
| `shared/focus-ring` | `FOCUS_RING`, the classes of the focus ring of `ui` for a `<button>` that an app draws itself. Elections and vinyl use it. |
| `shared/form-drawer` | `FormDrawer`, the drawer of a record form: its title, its fields, and the buttons that cancel and save. A save that fails keeps the drawer open and shows the error in it. A close with changes asks first, and `FormDraft` keeps the changes in the storage of the tab. Places and vinyl use it. |
| `shared/photos` | The photos of a record in a form. `PhotosField` is the grid that shows, adds, sorts, and removes them. `usePhotoUploads` uploads the new files when the form saves, with the progress of each. Mimir signs an upload address for each file, and the browser puts the file there. An upload with no answer tries again. Places uses it. |
| `shared/pages` | `ErrorPage` and `NotFoundPage`, which the `app/error.tsx` and `app/not-found.tsx` of each app re-export as their default exports, and `notFoundMetadata`, which `app/not-found.tsx` re-exports as its `metadata`. `appTitle` gives the `title` of the root layout of each app: the name of the app on the home page, and `Users | Admin` on each other page (`formatTitle`). |
| `shared/testing/setup` | The Vitest setup of the app tests, which each app names in `setupFiles`. It adds the matchers of `@testing-library/jest-dom`, patches `Request` so that it takes a same-origin path, as a browser does, and sets the wait of `waitFor` and `findBy` from the shared config. In a DOM environment, it also cleans up after each test, and ends the fake clock of the test. It stubs `ResizeObserver`, `Element.animate`, and the `getBoundingClientRect` of a `Range`, which jsdom does not give. |
| `shared/testing/fake-timeouts` | `withFakeTimeouts`, which runs part of a jsdom case on a fake `setTimeout`, and keeps the frames of jsdom on the real clock. |
| `shared/globals.css` | Global stylesheet: `ui/tailwind.css`, which gives the two font families, `--font-sans`, and `--font-mono`, the root styles, and a `dark` variant that follows the `.dark` class, else the OS while the root has no `.light` class. `AppearanceProvider` from `ui/providers/appearance` sets the classes. |

`shared/globals.css` names no Tailwind sources.
Each app imports its `app/sources.css` after it, and names its own sources.
`scripts/sources/css.ts` writes that file before `next build` and `next dev`, and git does not keep it.
For `next build`, the file names each file of `shared/src` and `ui/src` that the app imports, so the CSS of the app holds no class of a module that the app does not use.
It also takes out the breakpoint classes of `ui/tailwind.css` that the app cannot make.
The script finds the breakpoints of the app from the keys of its maps, so write a responsive prop as a map with literal keys, such as `{ initial: 1, md: 2 }`.
For `next dev`, it names all of `shared/src` and `ui/src`, so a new import gets its classes with no new run.
`src/__tests__/workspace/css-sources.test.ts` holds the list of each app to its import graph, and fails when the file takes out a class that the app can make.

## 2. The server of the app images

`src/server/serve-next.ts` runs a Next app in its image, in place of the `server.js` of the standalone output.
It writes the stored settings of the reader on `<html>` of each HTML page (`markHtml`), from the cookies of the request, so the first paint shows the theme, the density, the motion, and the sidebar with no script (CONVENTIONS §3.13).
An HTML page is then private to the reader: `Cache-Control: private, no-cache`, `Vary: Cookie`, and no `ETag`.
The server compresses each response with gzip, after the marks.
`pnpm --filter shared build` writes the bundle to `dist/serve-next.js`, and the `Dockerfile` runs it beside the `server.js` of the app.
`next dev` has no such layer, so there the settings apply at hydration.

## 3. Commands

A script of `shared` is in `scripts/<group>/`, with one folder for each group of scripts, as in `ui`.
Thus `pnpm intl` runs `scripts/intl/extract.ts`, and an app runs `scripts/sources/css.ts`.
No script file is at the top of `scripts/`.
Node runs each script, with no other runner.

| Goal | Command |
|---|---|
| Test | `pnpm --filter shared test` |
| Test the workspace checks | `pnpm --filter shared test:workspace` |
| Build the server of the app images | `pnpm --filter shared build` |
| Generate the Mimir types | `pnpm --filter shared openapi` |
| Write the English message catalog, `src/locale/lang/en.json` | `pnpm --filter shared intl` |
| Put each sentence of the Markdown of the repository on its own line (`--check` writes nothing, and fails on a change) | `pnpm --filter shared rewrap` |
| Write the Tailwind sources of an app, `app/sources.css` (`--full` for all of `shared/src` and `ui/src`) | `node ../../packages/shared/scripts/sources/css.ts`, from the folder of the app |

## 4. Tests

The `unit` project of Vitest holds the tests of this package.
The `workspace` project holds the tests in `src/__tests__/workspace/`, which read more than one package.
They check the Tailwind sources of each app and the rules of `ui` on its consumers.
They also check the files of the repository: the rule documents, the citations of CLAUDE.md and CONVENTIONS, the line of each sentence of the Markdown, the Biome plugins, the Dockerfile pins, the Playwright pins, the commitlint rule for Dependabot headers, and the release age of the dependencies.
Each `inputs` list of the `check-types` task names `vitest.shared.mts`, because `tsc` checks that file in each package (`check-types-input-boundary.test.ts`).
A check that has a half in `ui` has the same file name as the check of `ui`, and the check of `ui` gives the reason of the rule.

The checks read the source with the readers that `ui` exports from `ui/scripts/source/*`.
`ui` does not know its consumers (CONVENTIONS.md §1.3), so a check of a consumer goes here, not in `ui`.
The `test:workspace` task of Turbo takes the files of the repository as inputs.
An edit to the source of an app leaves the cache of `unit` in place.

## 5. Consumers

Each app uses the providers, the stylesheet, and the error and 404 pages.
Admin, places, picks, numbers, and vinyl also use the auth UI and the account page.
[`apps/places`](../../apps/places/README.md), [`apps/picks`](../../apps/picks/README.md), and [`apps/numbers`](../../apps/numbers/README.md) use the Mimir types.
[`apps/vinyl`](../../apps/vinyl/README.md) uses `shared/env`.
This package depends on [`ui`](../ui/README.md).

---

**See also:** [`../../README.md`](../../README.md), [`../../CONVENTIONS.md`](../../CONVENTIONS.md).
