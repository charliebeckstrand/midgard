# Layouts

> **Quick-glance index of `ui/layouts`.**
> Page-level scaffolds: full-page frames and app shells for a route.
> Each layout and each slot is static ([`../REFERENCE.md`](../REFERENCE.md) §2).
> The state of `SidebarLayout` and `StackedLayout` is in client parts that the frame renders.

```ts
import { AuthLayout, SidebarLayout, StackedLayout } from 'ui/layouts'
```

Each export ships its `<Name>Props` type beside it.
Per-layout behavior, props, and defaults live in the TSDoc.

Each layout renders its main slot as a `<main>`, or as a `<div>` inside the main slot of another layout, through the internal `Landmark` primitive.

## `AuthLayout`: unauthenticated pages

Static frame for sign-in, registration, and other single-card pages.

| Export | Summary |
|---|---|
| `AuthLayout` | Full-viewport layout that centers its content on both axes; the frame for unauthenticated single-card pages. |

## `StackedLayout`: vertical page scaffold

Static scaffold: a min-height-collapsing column with fixed-height ends around a flexing body.
The page scrolls.
`stickyHeader` pins the header.
With a `header`, a "Skip to content" link is first in the tab order, as in `SidebarLayout`.
The link, the header, and the main slot are client parts.

| Export | Summary |
|---|---|
| `StackedLayout` | Vertically stacked page scaffold (`data-slot="stacked-layout"`). The `header` and `footer` props have a fixed height. The `children` fill the body (`data-slot="body"`), which flexes between them, is a flex column, and is the main landmark. |

## `DashboardLayout`: stacked content with a filter rail

Static layout: a stacked column with a responsive filter rail.
Its filter drawer is a client part.

| Export | Summary |
|---|---|
| `DashboardLayout` | Stacked content layout with filters inline beside the main column or in a drawer, by breakpoint (`data-slot="dashboard-layout"`). |

## `SidebarLayout`: sidebar app shell

Static app shell: an inline sidebar or a drawer-and-navbar, and a content region.
The page scrolls.
Its panel, sheet, drawer, and sticky bars are client parts.

| Export | Summary |
|---|---|
| `SidebarLayout` | App shell with a sidebar, or a drawer and navbar on a narrow screen. Each region is a prop, such as `header`, `footer`, and an end `aside`. The `children` fill the body of the content column, which is the main landmark. |
| `SidebarLayoutAside` | Card slot of the `aside` (`data-slot="aside"`), with the surface of the content card. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`PROVIDERS.md`](PROVIDERS.md) · [`../REFERENCE.md`](../REFERENCE.md) §2.
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
