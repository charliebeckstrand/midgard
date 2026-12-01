# Core

> **Quick-glance index of `ui/core`.** These are the small helpers that an app shares with the components. They compose classes, make typed contexts, coerce attributes, and compose event handlers. They also announce to a screen reader, and help with files, cookies, and dates. The recipe **engine** also lives under `core/recipe/`, but it is internal and only the recipe layer reaches it (see [`RECIPES.md`](RECIPES.md)).

```ts
import { cn, createContext, announce } from 'ui/core'
```

| Export | Summary |
|---|---|
| `cn` | Class composer: `clsx` plus `tailwind-merge` extended with the density utilities, memoized on its arguments. |
| `createContext` | Creates a typed React 19 context and its consumer hook. Outside a provider, the hook throws, gives a default, or throws an error that names the wrapper (`within`) or that the caller gives. |
| `Severity` *(type)* | Field validation / status severity: `'error' \| 'warning' \| 'success'`. |
| `dataAttr` | Coerces a boolean flag to `''` / `undefined` for a spread-safe `data-*` presence attribute. |
| `ariaAttr` | Coerces a boolean flag to `true` / `undefined` for a spread-safe ARIA boolean attribute. |
| `composeEventHandlers` | Composes a caller's forwarded handler with the library's; theirs first, then ours unless they prevented default. |
| `announce` | Imperative screen-reader announcement via a shared visually-hidden `aria-live` region on `document.body`. The first message after the region is created waits for the next paint and then 100ms, so the region is in the accessibility tree first. A repeat of the current text gets a trailing no-break space, so it is a real change. |
| `downloadBlob` | Downloads a `Blob` under a file name through a transient object-URL anchor. The revoke of the URL waits for the next macrotask. A revoke in the same tick can stop the download in Firefox and Safari. |
| `rasterizeElement` | Draws an element to a PNG or JPEG `Blob` at twice its CSS size, as the page shows it now. Each scroll box shows at its offset. The live page does not change. The image embeds the latin face of the ui font. An image file, a canvas, and a typed field value do not show. |
| `RasterizeElementOptions` *(type)* | Options for `rasterizeElement`: the bitmap `type`, and `opaque`, which paints the surface under the element below the image. |
| `RasterImageType` *(type)* | The bitmap formats of a raster: `'image/png' \| 'image/jpeg'`. |
| `readCookie` | The value of a cookie by name, or `undefined`. In the browser it reads the cookies of the page. A server gives the `Cookie` header of the request. |
| `foldText` | The text with no accents and in lower case, the form that a search compares: "cafe" finds "Café". Fold the query and the text with it. |
| `toIsoDay` | The ISO date (`YYYY-MM-DD`) of the local day of a `Date`: the day key that the calendar gives a cell. A `Set` or a URL can hold it, and it sorts as text in the order of the days. Throws a `RangeError` for a year outside 1 to 9999. |
| `fromIsoDay` | The local midnight of the day of an ISO date, the inverse of `toIsoDay`. A calendar `value` takes it. Throws on a string that is not an ISO date. |
| `writeCookie` | Writes a cookie for each path of the site, `secure` on HTTPS, for one year by default. Keep a copy of each layout setting of the reader in a cookie. The server then renders it in the first paint (CONVENTIONS §3.13). Browser only. |
| `AnnounceOptions` *(type)* | Options for `announce` (politeness level). |
| `ComposeEventHandlersOptions` *(type)* | Options for `composeEventHandlers` (`checkForDefaultPrevented`). |
| `DensityStep` *(type)* | A step of density: a value of `data-density` and of the density context. |

> For declarative announcements that track a changing value, prefer `useA11yAnnouncements` ([`HOOKS.md`](HOOKS.md)) over calling `announce` directly.

## What lives in `core`

A file at the top of `core/` is a file that `core/index.ts` exports from. Such a file can also hold internal helpers, such as `localWallDate`. A folder in `core/` is a Tailwind plugin, which `styles/tailwind.css` loads with `@plugin`, with the helpers of the plugin. The one other folder is the recipe engine, `core/recipe/`. Each other helper of `ui` lives in `utilities/` ([`UTILITIES.md`](UTILITIES.md)). `core-home-boundary.test.ts` holds the rule.

## Internal

These helpers are `@internal`, because only the units of `ui` use them. Each importer reads the file that declares the helper (CONVENTIONS §9.3).

| Helpers | File |
|---|---|
| `localWallDate` | `core/iso-day.ts` |
| `densitySteps`, `InnerStep` | `core/density/steps.ts` |
| `defineScale`, `rampValue`, `Scale`, `ScaleStep` (the size scale engine) | `core/density/scale.ts` |

---

**See also:** [`UTILITIES.md`](UTILITIES.md) · [`RECIPES.md`](RECIPES.md) · [`HOOKS.md`](HOOKS.md) · [`../REFERENCE.md`](../REFERENCE.md). Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
