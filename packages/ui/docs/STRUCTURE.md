# Structure

> **Quick-glance index of `ui/structure`.** These units arrange other elements on the page. They have no behavior of their own: each one maps its props to flex, grid, spacing, and border classes. Per-unit props and defaults live in the TSDoc and in the docs site (`pnpm --filter ui dev`). For the components that you arrange with them, see [`COMPONENTS.md`](COMPONENTS.md).

Each unit is its own entry point under `ui/structure/*`, and that is its one import path:

```ts
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
```

A unit has no bare `ui/<name>` path, as for the modules. The `./*` key of `package.json` `exports` gives the components only. `package-exports-boundary.test.ts` holds the rule.

Every structure unit is static, so it renders in React Server Components ([`../REFERENCE.md`](../REFERENCE.md) §2). A unit that handles input or holds content in a surface, such as `group` or `card`, stays in [`COMPONENTS.md`](COMPONENTS.md). `divider` draws a line, but it holds no content, so it is a structure unit.

## Units

| Unit | Summary |
|---|---|
| `box` | A `<div>` with padding, radius, background, and outline tokens. The padding takes the step of the nearest density scope. A `density` step makes it a density scope. With an `href`, it renders a link that stays a block. |
| `columns` | A grid of equal columns, with a responsive count of columns and a gap on the scale of `flex`. The gap takes the step of the nearest density scope. `ColumnsItem` is a cell that spans more than one column, or the whole row with `'full'`. |
| `container` | A centered `<div>` with a maximum width from `lg` up and horizontal padding at every width. |
| `divider` | A styled `<hr>` that separates content, with a `horizontal` or a `vertical` orientation. `soft` lightens the line. It keeps the `separator` role of the native element. |
| `flex` | A flex container with responsive direction, gap, alignment, and wrap. The gap takes the step of the nearest density scope. `as="span"` renders a `<span>` for phrasing content, such as the label of a button. |
| `spacer` | An empty flex item that fills the free space and pushes its siblings apart. |
| `split` | A two-pane grid with a responsive orientation, a ratio between the panes, and a gap on the scale of `flex`. The gap takes the step of the nearest density scope. |
| `stack` | A vertical `flex`: children stack in a column. It takes `as` from `flex`. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`LAYOUTS.md`](LAYOUTS.md) · [`../REFERENCE.md`](../REFERENCE.md). Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
