# ui roadmap

> **Goal: small, clear work that a person can finish in one pull request.**
> Each item names its proof.
> A larger change gets its own assessment first.

This file covers the foundation layers of `ui`: `core`, `primitives`, `hooks`, `providers`, `recipes`, `utilities`, `layouts`, `structure`, `server`, and `types`.
[`src/components/ROADMAP.md`](src/components/ROADMAP.md) covers the components.
Each module has its own roadmap: [`chart`](src/modules/chart/ROADMAP.md), [`chat`](src/modules/chat/ROADMAP.md), [`dashboard`](src/modules/dashboard/ROADMAP.md), [`form`](src/modules/form/ROADMAP.md), [`grid`](src/modules/grid/ROADMAP.md), [`kanban`](src/modules/kanban/ROADMAP.md), [`map`](src/modules/map/ROADMAP.md), [`query`](src/modules/query/ROADMAP.md), and [`wysiwyg`](src/modules/wysiwyg/ROADMAP.md).
The plans in [`docs/plans`](docs/plans) hold the larger decisions, such as the I18N plan.

## Next

1. **A bench for the open of a modal overlay.**
   `Overlay` in [`primitives/overlay`](src/primitives/overlay) moves the focus, locks the scroll, and seals the page with `inert`.
   The seal touches each element outside the panel, so its cost grows with the page.
   The browser suite benches the popover, the menu, and the tooltip, but no bench opens a Dialog.
   Add `__benchmarks__/browser/overlay-open.bench.tsx`, which opens and closes a Dialog over a page of many siblings.
   Record the findings in a dated section of a new file in [`__benchmarks__/browser/findings/`](src/__benchmarks__/browser/findings), and add the file to the list of [`__benchmarks__/browser/README.md`](src/__benchmarks__/browser/README.md) ([`CONVENTIONS.md`](../../CONVENTIONS.md) §12.6).

---

**See also:** [`REFERENCE.md`](REFERENCE.md) · [`src/recipes/README.md`](src/recipes/README.md) · [`docs/`](docs) (the surface indexes).
