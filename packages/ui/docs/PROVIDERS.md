# Providers

> **Quick-glance index of `ui/providers/*`.**
> Providers give ambient state to client components through React context ([`../REFERENCE.md`](../REFERENCE.md) §2).
> A provider is here only when many unrelated components read it; one that serves one unit, such as `ToastProvider`, stays with that unit.

```ts
import { AppearanceProvider } from 'ui/providers/appearance'
import { DensityProvider } from 'ui/providers/density'
import { UIProvider } from 'ui/providers/ui'
```

## `ui/providers/ui`: app-root integration

The integration point that an app mounts once in its client providers.

| Export | Summary |
|---|---|
| `UIProvider` | App-root integration point: the framework link, the default portal container, the current `pathname`, the `icons`, and the hosts of `useConfirm` and `useToast`. It also keeps the hue of each focus ring in phase under the `aurora` Focus setting. |
| `UIProviderProps` *(type)* | Props for `UIProvider`. |
| `GlyphIcons` *(type)* | The icons that an app gives in place of the Lucide defaults, by the Lucide name of each glyph. |
| `GlyphIconName` *(type)* | The Lucide name of a glyph that ui draws, a key of `GlyphIcons`. |
| `CurrentPathMatch` *(type)* | How an item `href` matches the `pathname`: `exact`, or `prefix` to also match each path under the `href`. |
| `useLink` | Reads the app-registered framework link component from `<UIProvider>`. |
| `usePortalContainer` | Resolves a portal's container: explicit per-call value, then ambient `<UIProvider>` value, then `null`. |
| `PortalContainer` *(type)* | DOM node to teleport portaled UI into, or `null` to defer to each portal's own fallback. |

## `ui/providers/appearance`

| Export | Summary |
|---|---|
| `AppearanceProvider` | App-root owner of the theme, density, motion, sidebar, surfaces, Mark motion, and Focus preferences. It writes each preference except the Mark motion as classes on the root element. Each Mark reads the Mark motion when it moves. |
| `AppearanceProviderProps` *(type)* | Props for `AppearanceProvider`: `children`, `mark`, the settings of the app for each `Mark`, and `focus`, the focus ring of the app. |
| `AppearanceMarkOptions` *(type)* | The `mark` of `AppearanceProvider`: `animate`, the most motion of a `Mark` of the app. |
| `AppearanceFocusOptions` *(type)* | The `focus` of `AppearanceProvider`: the `color` of the Focus "Default", and the `presets` of the Focus picker. |
| `AppearanceFocusColor` *(type)* | A color of the focus ring of an app: `aurora`, a preset name, or a CSS color. |
| `AppearanceFocusPreset` *(type)* | A preset of the Focus picker: `aurora`, a preset name, or a `name` and a CSS `color`. |
| `AppearanceSettings` | Settings icon button that opens a dialog with the appearance, surfaces, density, motion, and Focus pickers, plus optional fields and tabs of the app. `trigger` replaces the button. A Mark tab holds the Mark motion picker when the app allows two or more modes. |
| `AppearanceDirectionField` | The Direction picker of `AppearanceSettings`: System, Left to right, or Right to left, for the outermost `LocaleProvider`. The dialog does not show it by default; give it as a child of `AppearanceSettings` to enable it. |
| `AppearanceFocusField` | The Focus picker of `AppearanceSettings`, for the `focus` of the nearest `AppearanceProvider`. The dialog shows it; give it elsewhere, such as on a settings page, to let the reader pick the focus ring there. |
| `AppearanceLanguageField` | The Language picker of `AppearanceSettings`, for the `locales` of the nearest `LocaleProvider`. Give it as a child of `AppearanceSettings`. |
| `AppearanceSidebarField` | The Sidebar picker of `AppearanceSettings`, for a `SidebarLayout`. Give it as a child of `AppearanceSettings`, or in one of its `tabs`. `label` replaces the label "Sidebar". |
| `AppearanceSidebarFieldProps` *(type)* | Props for `AppearanceSidebarField`: the label of the picker, and the props of the `div` of its field. |
| `AppearanceSettingsProps` *(type)* | Props for `AppearanceSettings`: the fill style of the button, or a trigger in its place. Also more fields for the dialog, tabs of fields, and the switch of the tabs. |
| `AppearanceSettingsTab` *(type)* | One tab of `tabs`: its label and its fields. |
| `useAppearance` | Reads each preference and its setter from the nearest `AppearanceProvider`; throws outside one. |
| `AppearanceContextValue` *(type)* | The value that `useAppearance` returns. |
| `ThemeMode` *(type)* | Theme preference: `light`, `dark`, or `system`. |
| `themeModes` | The theme modes, for a theme picker, each with a translated `message`. |
| `MotionMode` *(type)* | Motion preference: `system` or `reduced`. |
| `motionModes` | The motion modes, for a motion picker, each with a translated `message`. |
| `MarkMotionMode` *(type)* | Mark motion preference: `default`, `reduced`, or `none`. |
| `markMotionModes` | The Mark motion modes, for a Mark motion picker, each with a translated `message`. |
| `FocusMode` *(type)* | Focus preference: `default` (the `focus` of the app, else blue), `aurora` (a ring whose hue turns), or a preset such as `rose`. |
| `focusModes` | The built-in Focus modes, for a Focus picker, each with a translated `message`. |
| `SidebarMode` *(type)* | Sidebar preference for a `SidebarLayout`: `locked` or `offcanvas`. |
| `sidebarModes` | The sidebar modes, for a sidebar picker, each with a translated `message`. |
| `SurfaceMode` *(type)* | Surfaces preference for each Dialog, Drawer, and Sheet panel: `solid` or `glass`. |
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
| `useResolvedGlass` | Resolves the `surface` variant of a Popover, a Menu, or a Tooltip from its `glass` prop and the ambient flag. |

## `ui/providers/headless`

Escape hatch that strips chrome from headless-aware descendants so they render the bare semantic element.

| Export | Summary |
|---|---|
| `HeadlessProvider` | Escape-hatch provider that strips chrome from headless-aware descendants so they render the bare semantic element. |
| `HeadlessProviderProps` *(type)* | Props for `HeadlessProvider`. |
| `useHeadless` | Reads the ambient headless flag; `false` outside a `<HeadlessProvider>`. |

## `ui/providers/locale`

The locale of the app sets the `Intl` formats and the language of the messages of ui.
The catalogs of ui are in `src/primitives/intl/lang`, and `pnpm intl` writes the English catalog.

Each build of an app or of the docs precompiles each message and has no message parser (`scripts/intl/loader.ts`).
So each `defaultMessage` is a string literal in an object literal.

`intl-precompile-boundary.test.ts` runs the loader on each module that a build of ui bundles.

`intl-coverage-boundary.test.ts` holds three rules.
Each text of ui that a person sees or hears comes from a message, each format takes the locale, and a message formats its numbers.

To add a language, add `<language>.json` to `src/primitives/intl/lang`.
Then run `pnpm intl`.
Each package that gives its own catalog adds the language to it too.

| Export | Summary |
|---|---|
| `LocaleProvider` | Broadcasts `Intl` formatting defaults, and gives the controls of ui their messages in the language of the locale. It opens a direction scope from its locale or its `dir`, and takes the `locales` that the reader can choose. |
| `LocaleProviderProps` *(type)* | Props for `LocaleProvider`: the `LocaleConfig` fields, the optional `locales` that the reader can choose from, an optional `dir`, and optional `catalogs`. |
| `LocaleConfig` *(type)* | Ambient `Intl` defaults: `locale`, `currency`, `numberFormat`, `dateFormat`, and `timeZone`. |
| `useLocale` | Reads the ambient `LocaleConfig` from the nearest `<LocaleProvider>`; returns `{}` outside one. |
| `CATALOG_LOCALES` | The locales that ui has the text of: English, then the language of each translation of ui. Give it to the `locales` of `LocaleProvider`. |
| `LOCALE_COOKIE` | The name of the cookie that holds the locale choice of the reader. |
| `resolveRequestLocale` | Resolves the locale of a request on the server from the locale cookie and the `Accept-Language` header, as the provider resolves it in the browser. |
| `RequestLocaleInput` *(type)* | The request values that `resolveRequestLocale` reads: the cookie, the header, and the `locales`. |
| `useFormat` | Resolves a `FormatSpec` to a memoized `(value) => string` formatter, folding in the ambient locale / currency / number-format defaults. |
| `useDateFormat` | Resolves `Intl.DateTimeFormat` options to a memoized formatter in the locale and the zone of the provider, or `undefined` until hydration. To render a date, use `DateTime`. |
| `FormatSpec` *(type)* | What `useFormat` formats a value as: a numeric `Intl` format (`number`/`integer`/`currency`/`percent`/`compact`) or a prefixed `id` (`INV-42`). |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`HOOKS.md`](HOOKS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
