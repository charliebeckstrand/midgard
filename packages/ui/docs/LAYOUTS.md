# Layouts

> **Quick-glance index of `ui/layouts`.** Page-level scaffolds: full-page frames and app shells that compose `ui` primitives into the outer structure of a route. The families split across the two tiers ([`../REFERENCE.md`](../REFERENCE.md) §2): `AuthLayout` and the `StackedLayout` family are **static** (server-renderable); `DashboardLayout` and the `SidebarLayout` family are **client** components. `StackedLayoutBody` is the one client part of its family.

```ts
import { AuthLayout, SidebarLayout, StackedLayout } from 'ui/layouts'
```

Each export ships its `<Name>Props` type beside it. Per-layout behavior, props, and defaults live in the TSDoc.

Each layout renders its main slot as a `<main>`. In a `SidebarLayout`, the main landmark is the content column, so the header with the title of the page is in it. A layout can sit inside the main slot of another layout, such as the preview of an app. Its main slot is then a `<div>`, so the page keeps one main landmark. The drawer navbar of a `SidebarLayout` is then not a region, so the page does not have two regions with one name. The layouts get this from `Landmark` in `primitives/landmark` ([`PRIMITIVES.md`](PRIMITIVES.md)).

## `AuthLayout`: unauthenticated pages

Static frame for sign-in, registration, and other single-card pages.

| Export | Summary |
|---|---|
| `AuthLayout` | Full-viewport layout that centers its content on both axes; the frame for unauthenticated single-card pages. |

## `StackedLayout`: vertical page scaffold

Static scaffold, apart from its client body: a min-height-collapsing column with fixed-height ends around a flexing, scrolling body.

| Export | Summary |
|---|---|
| `StackedLayout` | Vertically stacked page scaffold hosting the header, body, and footer slots; the body flexes between fixed-height ends, with no gap. The body scrolls only under a parent that bounds its height. A page shell with the height of the viewport (`h-dvh print:h-auto`) makes the body the box that scrolls. The document is then never taller than the screen, so Chrome on iOS does not shift it on a load (`data-slot="stacked-layout"`). |
| `StackedLayoutHeader` | Fixed-height header slot (`data-slot="header"`). |
| `StackedLayoutBody` | Flexible, vertically scrolling main slot taking the height between header and footer; it scrolls only under a bounded parent. It contains its positioned elements, and it prints whole (`data-slot="body"`). While it scrolls and holds no control, it is a Tab stop, so a keyboard can scroll it. While it holds a control, the keyboard scrolls it from that control, so it adds no Tab stop. It is a client part. |
| `StackedLayoutFooter` | Fixed-height footer slot (`data-slot="footer"`). |

## `DashboardLayout`: stacked content with a filter rail

Client layout building on `StackedLayout` with a responsive filter rail.

| Export | Summary |
|---|---|
| `DashboardLayout` | Stacked content layout with a responsive filter rail. Its `layout` sets the place of the filters at each breakpoint. An `inline` layout puts them beside the main column. A `drawer` layout puts them in an offcanvas drawer that a button opens. The default is a drawer on a compact or a medium viewport, and inline when expanded. In the drawer layout, the inline copy of the filters is in a hidden `<Activity>`, so only the copy on screen runs effects (`data-slot="dashboard-layout"`). |

## `SidebarLayout`: sidebar app shell

Client app shell: an inline sidebar or a drawer-and-navbar, and a content region.

| Export | Summary |
|---|---|
| `SidebarLayout` | App shell: an inline sidebar (a panel, or a hover-revealed floating sheet) or a drawer-and-navbar, and a density-aware content region. Its `layout` chooses at each breakpoint: a drawer on a compact or a medium viewport, and inline when expanded. The Sidebar setting of `AppearanceProvider` selects the inline sidebar. The `locked` sidebar is a panel, and the `offcanvas` sidebar is a floating sheet. The ⌘B or Ctrl+B key toggles it one time for each press. When it changes to `offcanvas` while the focus is in the panel, the focus moves to the main landmark. The drawer and the floating sheet have the name "Navigation". Each of the panel, the drawer, and the floating sheet holds a copy of the `sidebar`. While the panel does not show, its copy is in a hidden `Activity`. That copy stays in the DOM and keeps its state, but it runs no effects. Thus only the copy that shows acts. The copies of an uncontrolled `Sidebar` share its active value, so each copy marks the same item as current. The `aside` is in a hidden `Activity` in the drawer layout too. The layout has the height of the viewport, or of a size container around it (`100cqh`). The content column scrolls in it at each width. The document does not scroll. The column is a Tab stop only while it scrolls and holds no control. The navbar of the drawer layout is above the scroller, so the scroll bar starts below it. The panel of the inline layout scrolls on its own beside the scroller. `scrollRef` reaches the scroller, for a scroll restoration such as the one of the docs. While the header sticks (`stickyHeader`), its height is the top `scroll-padding` of the scroller. A scroll into view, an anchor, and a `Lightbox` flight keep clear of it. In print, the layout has the height of its content. The sidebar sits on the start edge. An optional `aside` panel sits on the end edge in the inline layout. It has the height of the layout and scrolls on its own. While it scrolls, it is a Tab stop. Its content goes in a `SidebarLayoutAside`, the card that has the surface of the content. The content column is the main landmark: it holds the header, the body, and the footer. A "Skip to content" link is first in the tab order, and it is in the server HTML. It shows only while it has the focus, and it moves the focus to the main landmark, which takes `tabindex="-1"` until it loses the focus. Inside the main slot of another layout, the content column is a `<div>`, and the layout renders no link. |
| `SidebarLayoutHeader` | Header slot; surfaces the layout's `actions` in the inline layout (`data-slot="header"`). |
| `SidebarLayoutBody` | Body slot (`data-slot="body"`); scrolls with the content column at each width. It is a `<div>` in the main landmark of the layout, and a `<main>` outside a layout. |
| `SidebarLayoutFooter` | Footer slot (`data-slot="footer"`). |
| `SidebarLayoutAside` | Card slot of the `aside` (`data-slot="aside"`): the surface and the gutter of the content card. It fills the height of the aside, and a taller card scrolls in the aside. While it does not show, the aside takes no room. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`PROVIDERS.md`](PROVIDERS.md) · [`../REFERENCE.md`](../REFERENCE.md) §2. Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
