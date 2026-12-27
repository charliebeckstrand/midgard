# Core

> **Quick-glance index of `ui/core`.**
> The small helpers that an app shares with the components.
> The TSDoc of each export records its behavior.
> The internal recipe engine in `core/recipe/` is in [`RECIPES.md`](RECIPES.md).

```ts
import { cn, createContext, announce } from 'ui/core'
```

| Export | Summary |
|---|---|
| `cn` | Class composer: `clsx` plus `tailwind-merge` with the density utilities. |
| `createContext` | Creates a typed React 19 context and its consumer hook. |
| `Severity` *(type)* | Field validation / status severity: `'error' \| 'warning' \| 'success'`. |
| `dataAttr` | Coerces a boolean flag to `''` / `undefined` for a spread-safe `data-*` presence attribute. |
| `ariaAttr` | Coerces a boolean flag to `true` / `undefined` for a spread-safe ARIA boolean attribute. |
| `composeEventHandlers` | Composes a caller's forwarded handler with the library's; theirs first, then ours unless they prevented default. |
| `announce` | Imperative screen-reader announcement through a shared visually-hidden `aria-live` region. |
| `downloadBlob` | Downloads a `Blob` under a file name through a transient object-URL anchor. |
| `rasterizeElement` | Draws an element to a PNG or JPEG `Blob`, as the page shows it now. |
| `RasterizeElementOptions` *(type)* | Options for `rasterizeElement`: the bitmap `type` and `opaque`. |
| `RasterImageType` *(type)* | The bitmap formats of a raster: `'image/png' \| 'image/jpeg'`. |
| `readCookie` | The value of a cookie by name, or `undefined`, from the page or from a `Cookie` header. |
| `foldText` | The text with no accents, in lower case, and with `ø`, `ł`, `đ`, `ħ`, `ŧ`, and `ı` as plain letters: the form that a search compares. |
| `isVirtualClick` | Whether a click comes from a key or a screen reader, not a pointer: the rule that opens a menu on its first row. |
| `toIsoDay` | The ISO date (`YYYY-MM-DD`) of the local day of a `Date`: the day key that the calendar gives a cell. |
| `fromIsoDay` | The local midnight of the day of an ISO date, the inverse of `toIsoDay`. |
| `writeCookie` | Writes a cookie for each path of the site. Browser only. |
| `AnnounceOptions` *(type)* | Options for `announce` (politeness level). |
| `ComposeEventHandlersOptions` *(type)* | Options for `composeEventHandlers` (`checkForDefaultPrevented`). |
| `DensityStep` *(type)* | A step of density: a value of `data-density` and of the density context. |

> For declarative announcements that track a changing value, prefer `useA11yAnnouncements` ([`HOOKS.md`](HOOKS.md)) over calling `announce` directly.

## What lives in `core`

The files that `core/index.ts` exports from, the Tailwind plugin folders, and the recipe engine.
Each other helper lives in `utilities/` ([`UTILITIES.md`](UTILITIES.md)).
`core-home-boundary.test.ts` holds the rule.

## Internal

These helpers are `@internal`, because only the units of `ui` use them.
Each importer reads the file that declares the helper (CONVENTIONS §9.3).

| Helpers | File |
|---|---|
| `densitySteps`, `InnerStep` | `core/density/steps.ts` |
| `defineScale`, `rampValue`, `Scale`, `ScaleStep` (the size scale engine) | `core/density/scale.ts` |
| `FOCUS_DEFAULT`, `FOCUS_PRESETS`, `FocusPreset`, `FocusTone`, `focusRootClass`, `focusToneClass`, `FOCUS_ROOT_CLASSES`, `ROOT_FOCUS_AURORA_CLASS` (the colors and the classes of the Focus) | `core/focus/root.ts` |

---

**See also:** [`UTILITIES.md`](UTILITIES.md) · [`RECIPES.md`](RECIPES.md) · [`HOOKS.md`](HOOKS.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
