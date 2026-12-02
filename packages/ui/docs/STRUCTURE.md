# Structure

> **Quick-glance index of `ui/structure`.**
> Static units that arrange or separate other elements.
> Each one maps its props to flex, grid, spacing, and border classes.
> The TSDoc of each unit records its props and defaults.

Each unit is its own entry point under `ui/structure/*`, and that is its one import path:

```ts
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
```

A unit has no bare `ui/<name>` path (CONVENTIONS §9.1).
`package-exports-boundary.test.ts` holds the rule.

Each unit is static ([`../REFERENCE.md`](../REFERENCE.md) §2).
A unit that handles input or holds content in a surface, such as `group` or `card`, is in [`COMPONENTS.md`](COMPONENTS.md).

## Units

| Unit | Summary |
|---|---|
| `box` | A `<div>` with padding, radius, background, and outline tokens. It can be a density scope or a link. |
| `columns` | A grid of equal columns, with a responsive count of columns. `ColumnsItem` is a cell that spans more than one column. |
| `container` | A centered `<div>` with a maximum width from `lg` up and horizontal padding at every width. |
| `divider` | A styled `<hr>` that separates content, horizontal or vertical. |
| `flex` | A flex container with responsive direction, gap, alignment, and wrap. Its gap steps with density. |
| `spacer` | An empty flex item that fills the free space and pushes its siblings apart. |
| `split` | A two-pane grid with a responsive orientation and a ratio between the panes. |
| `stack` | A vertical `flex`: children stack in a column. It takes `as` from `flex`. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`LAYOUTS.md`](LAYOUTS.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
