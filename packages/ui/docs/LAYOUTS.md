# Layouts

> **Quick-glance index of `ui/layouts`.**
> Page-level scaffolds: full-page frames and app shells for a route.
> `AuthLayout` and the `StackedLayout` family are static; the others are client components ([`../REFERENCE.md`](../REFERENCE.md) §2).
> A static layout renders its client behavior through the internal parts of `primitives/layout` ([`PRIMITIVES.md`](PRIMITIVES.md)).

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

Static scaffold: a min-height-collapsing column with fixed-height ends around a flexing, scrolling body.

| Export | Summary |
|---|---|
| `StackedLayout` | Vertically stacked page scaffold: the body flexes between fixed-height header and footer slots (`data-slot="stacked-layout"`). |
| `StackedLayoutHeader` | Fixed-height header slot (`data-slot="header"`). |
| `StackedLayoutBody` | Flexible, vertically scrolling main slot between header and footer (`data-slot="body"`). Its scroll box is the client part `LayoutScroller`. |
| `StackedLayoutFooter` | Fixed-height footer slot (`data-slot="footer"`). |

## `DashboardLayout`: stacked content with a filter rail

Client layout building on `StackedLayout` with a responsive filter rail.

| Export | Summary |
|---|---|
| `DashboardLayout` | Stacked content layout with filters inline beside the main column or in a drawer, by breakpoint (`data-slot="dashboard-layout"`). |

## `SidebarLayout`: sidebar app shell

Client app shell: an inline sidebar or a drawer-and-navbar, and a content region.

| Export | Summary |
|---|---|
| `SidebarLayout` | App shell with a sidebar, or a drawer and navbar on a narrow screen. It has an optional end `aside` and a content column that is the main landmark. |
| `SidebarLayoutHeader` | Header slot; shows the `actions` of the layout in the inline layout (`data-slot="header"`). |
| `SidebarLayoutBody` | Body slot (`data-slot="body"`) in the content column. |
| `SidebarLayoutFooter` | Footer slot (`data-slot="footer"`). |
| `SidebarLayoutAside` | Card slot of the `aside` (`data-slot="aside"`), with the surface of the content card. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`PROVIDERS.md`](PROVIDERS.md) · [`../REFERENCE.md`](../REFERENCE.md) §2.
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
