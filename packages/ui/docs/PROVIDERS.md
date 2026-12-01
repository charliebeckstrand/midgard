# Providers

> **Quick-glance index of `ui/providers/*`.** Providers configure the **client** tier. They give ambient state (appearance, density, glass, locale, motion, and link/portal integration) to descendant client components through React context. A provider is here only when many unrelated components read it. A provider that serves one unit stays with that unit: `ToastProvider` is in `ui/toast`, and `ChatEmbedProvider` is in `ui/modules/chat`. Density also crosses to static components as a `data-density` attribute. A static (server-renderable) component reads no context; see [`../REFERENCE.md`](../REFERENCE.md) §2 for the server/client boundary.

```ts
import { AppearanceProvider } from 'ui/providers/appearance'
import { DensityProvider } from 'ui/providers/density'
import { UIProvider } from 'ui/providers/ui'
```

## `ui/providers/ui`: app-root integration

The integration point that an app mounts once in its client providers. The server functions that write the stored settings on the root element are in `ui/server` ([`SERVER.md`](SERVER.md)).

| Export | Summary |
|---|---|
| `UIProvider` | App-root integration point: the framework link, the default portal container, the current `pathname`, and the `icons` that replace the Lucide defaults of ui. It mounts the hosts of `useConfirm` and `useToast`. Put `LocaleProvider` above it. |
| `UIProviderProps` *(type)* | Props for `UIProvider`. |
| `GlyphIcons` *(type)* | The icons that an app gives in place of the Lucide defaults, by the Lucide name of each glyph, such as `{ X: <FontAwesomeIcon icon={faXmark} /> }`. Each value is an element that forwards `className`, `style`, and ARIA attributes to its `<svg>`. It does not get the drawing props of Lucide, such as `strokeWidth` and `size`. A glyph with no `aria-label`, `aria-labelledby`, or `role` gives it `aria-hidden="true"`. A nested provider merges its icons over the outer icons. |
| `GlyphIconName` *(type)* | The Lucide name of a glyph that ui draws, a key of `GlyphIcons`. |
| `CurrentPathMatch` *(type)* | How an item `href` matches the `pathname`: `exact`, or `prefix` to also match each path under the `href`. |
| `useLink` | Reads the app-registered framework link component from `<UIProvider>`. |
| `usePortalContainer` | Resolves a portal's container: explicit per-call value, then ambient `<UIProvider>` value, then `null`. |
| `PortalContainer` *(type)* | DOM node to teleport portaled UI into, or `null` to defer to each portal's own fallback. |

## `ui/providers/appearance`

An app mounts `AppearanceProvider` once, in `<body>` above all text. The server writes the stored settings on `<html>` (`rootMarks`), so `<html>` has `suppressHydrationWarning`. The stylesheet of the app must key its `dark` variant on the `.dark` class.

| Export | Summary |
|---|---|
| `AppearanceProvider` | App-root owner of the theme, density, motion, sidebar, and surfaces preferences. It keeps them in `localStorage` and writes them as classes on the root element. While the surfaces are `glass`, each Dialog, Drawer, and Sheet panel is glass. It loads the latin face of the font, and `ui/tailwind.css` holds the other faces. An app with a font of its own gives `font={false}`, and the provider loads no face. |
| `AppearanceProviderProps` *(type)* | Props for `AppearanceProvider`: `children` and `font`. |
| `AppearanceSettings` | Settings icon button that opens the appearance, surfaces, density, and motion pickers. `children` adds more fields. `tabs` adds tabs of fields after a "UI" tab of the pickers, and a `Segment` switches them. `animate` sets the switch of the tabs (`'fade'` by default, or `'slide'`). `variant` sets the fill style of the button (`'bare'` by default). |
| `AppearanceLanguageField` | The Language picker of `AppearanceSettings`: System and each `locales` entry of the nearest `LocaleProvider`, each under its name in its own language. Give it as a child of `AppearanceSettings` to set its position. It renders only under a `LocaleProvider` that has `locales`. |
| `AppearanceSidebarField` | The Sidebar picker of `AppearanceSettings`, with the key that toggles the sidebar (⌘B or Ctrl+B). Give it as a child of `AppearanceSettings` to set its position. It renders only inside a `SidebarLayout`, while the layout is inline. |
| `AppearanceSettingsProps` *(type)* | Props for `AppearanceSettings`: the fill style of the button, more fields for the dialog, tabs of fields, and the switch of the tabs. |
| `AppearanceSettingsTab` *(type)* | One tab of `tabs`: its label and its fields. |
| `useAppearance` | Reads the theme, the density, the motion, the sidebar, the surfaces, and their setters from the nearest `AppearanceProvider`; throws outside one. |
| `AppearanceContextValue` *(type)* | The value that `useAppearance` returns. |
| `ThemeMode` *(type)* | Theme preference: `light`, `dark`, or `system`. |
| `themeModes` | The theme modes, for a theme picker, each with a translated `message`. |
| `MotionMode` *(type)* | Motion preference: `system` follows the platform `prefers-reduced-motion` setting, and `reduced` reduces motion on each platform. |
| `motionModes` | The motion modes, for a motion picker, each with a translated `message`. |
| `SidebarMode` *(type)* | Sidebar preference: `locked` keeps the sidebar of a `SidebarLayout` in its panel where the layout is inline. `offcanvas` hides it at the start edge, and a pointer near the edge opens it. |
| `sidebarModes` | The sidebar modes, for a sidebar picker, each with a translated `message`. |
| `SurfaceMode` *(type)* | Surfaces preference: `solid` (the default) paints each Dialog, Drawer, and Sheet panel flat, and `glass` paints it as glass. A Popover, a Menu, a Tooltip, and a field do not follow it. |
| `surfaceModes` | The surface modes, for a surfaces picker, each with a translated `message`. |

## `ui/providers/density`

Opens a density scope for a region, and maps the friendly density levels to density steps.

| Export | Summary |
|---|---|
| `DensityProvider` | Opens a density scope for a region at a friendly level (`compact` / `snug` / `loose`). |
| `DensityProviderProps` *(type)* | Props for `DensityProvider`. |
| `DensityLevel` *(type)* | Friendly density level: the stored density setting and the `density` prop of `DensityProvider`; `'snug'` is the baseline. |
| `densityLevels` | The density levels, ordered loose → compact, for a density picker, each with a translated `message`. |
| `levelToStep` | Maps each friendly density level to its density step (loose→lg, snug→md, compact→sm). |

## `ui/providers/glass`

Sets the ambient glass flag so glass-aware chrome switches to its glass variant.

| Export | Summary |
|---|---|
| `GlassProvider` | Sets the ambient glass flag for the subtree. An RSC tree can host it. |
| `GlassProviderProps` *(type)* | Props for `GlassProvider`. |
| `useGlass` | Reads the ambient glass flag; `false` outside a `<GlassProvider>`. |
| `useResolvedGlass` | Resolves the `surface` variant of a Popover, a Menu, or a Tooltip. A set `glass` prop wins, so `false` opts out inside a `<GlassProvider>`; with no prop, the ambient flag decides. Dialog, Drawer, and Sheet panels follow the Surfaces setting instead. The phone sheet of a Menu or a DatePicker takes the glass of its popover. |

## `ui/providers/headless`

Escape hatch that strips chrome from headless-aware descendants so they render the bare semantic element.

| Export | Summary |
|---|---|
| `HeadlessProvider` | Escape-hatch provider that strips chrome from headless-aware descendants so they render the bare semantic element. Their content, such as an affix or a clear button, stays. |
| `HeadlessProviderProps` *(type)* | Props for `HeadlessProvider`. |
| `useHeadless` | Reads the ambient headless flag; `false` outside a `<HeadlessProvider>`. |

## `ui/providers/locale`

The locale of the app sets the `Intl` formats and the language of the messages of ui. The catalogs of ui are in `src/primitives/intl/lang`: the English catalog `en.json`, and a translation for each other language, named by its language subtag. A locale with no translation shows the English text. A value that a component formats itself follows the locale, but an argument inside a message, such as `{count, number}`, takes the English format. To add a language, add `<language>.json` there and run `pnpm intl`. Run `pnpm intl` to write the English catalog from the message descriptors in the source. The script also writes `index.ts` in each folder of catalogs, which gives a loader for each translation. A translation loads only when a provider shows its language, so a page in English loads no translation. The provider suspends until the translation loads, so the server render and the hydration render show the language with no English text first. `CATALOG_LOCALES` lists English and the language of each translation of ui. An app or a package gives the translations of its own messages through `catalogs`, and reads them through `useIntl` from `ui/primitives/intl`.

The Next build of an app and the build of the docs have no message parser. The `turbopack.rules` of `appConfig` in `auth` and the docs plugin `precompileMessages` (`src/docs/plugin/messages.ts`) run the message loader of ui (`scripts/intl/loader.ts`). It precompiles each message to the syntax tree of FormatJS. It reads each descriptor of a `defineMessage` or a `defineMessages` call, and each translation in a `lang` folder. It also removes each `description`, because only the translators read it. The build then gives the `no-parser` entry of FormatJS in place of the parser (`ui/primitives/intl/no-parser`). So each `defaultMessage` is a string literal, and each call takes an object literal. The build stops on any other form, and `intl-precompile-boundary.test.ts` finds it first. A message that reaches FormatJS as text in a build shows as its raw text. A name that the docs show from the source has no descriptor, so `formatName` (`src/docs/kit/names.ts`) gives its default as one literal element. The tests and the source keep the text and the parser.

To add a language, add its translation to each folder of catalogs, and name the file by the language subtag, such as `fr.json`. The folders are `src/primitives/intl/lang` of ui, `src/docs/lang` of the docs, and `src/locale/lang` of `shared`. Each translation holds each id of the English catalog of its folder. Then run `pnpm intl` in `ui` and in `shared`. The settings of the docs then show the language. The apps render in `en`, and their settings have no Language picker. The docs build writes the pages in it, and the tests of the catalogs and of the pages check it. The catalog test of `shared` fails when its folder does not have a translation in each language of ui. The catalog test of the docs fails on a translation in a language that ui does not have. Add a word list for the language to CONVENTIONS §13.9.

| Export | Summary |
|---|---|
| `LocaleProvider` | Broadcasts `Intl` formatting defaults, and gives the controls of ui their messages in the language of the locale; explicit component props still win. Its `dir` opens a direction scope that crosses portals. Its `locales` lets the reader choose the locale, and stores the choice in `localStorage` and a cookie. On a page that renders on a server, set its `locale`. |
| `LocaleProviderProps` *(type)* | Props for `LocaleProvider`: the `LocaleConfig` fields, the optional `locales` that the reader can choose from, an optional `dir`, and optional `catalogs`. |
| `LocaleConfig` *(type)* | Ambient `Intl` defaults: `locale`, `currency`, `numberFormat`, `dateFormat`, and `timeZone`. |
| `useLocale` | Reads the ambient `LocaleConfig` from the nearest `<LocaleProvider>`; returns `{}` outside one. |
| `CATALOG_LOCALES` | The locales that ui has the text of: English, then the language of each translation of ui. Give it to the `locales` of `LocaleProvider`. |
| `LOCALE_COOKIE` | The name of the cookie that holds the locale choice of the reader. |
| `resolveRequestLocale` | Resolves the locale of a request on the server from the locale cookie and the `Accept-Language` header, as the provider resolves it in the browser. |
| `RequestLocaleInput` *(type)* | The request values that `resolveRequestLocale` reads: the cookie, the header, and the `locales`. |
| `useFormat` | Resolves a `FormatSpec` to a memoized `(value) => string` formatter, folding in the ambient locale / currency / number-format defaults. |
| `useDateFormat` | Resolves `Intl.DateTimeFormat` options to a memoized formatter in the locale and the zone of the provider. It gives `undefined` until hydration, also with a set zone. The date data of the server and of the browser give different text for some formats. To render a date, use `DateTime` from `ui/date-time`. |
| `FormatSpec` *(type)* | What `useFormat` formats a value as: a numeric `Intl` format (`number`/`integer`/`currency`/`percent`/`compact`) or a prefixed `id` (`INV-42`). |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`HOOKS.md`](HOOKS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`../REFERENCE.md`](../REFERENCE.md). Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
