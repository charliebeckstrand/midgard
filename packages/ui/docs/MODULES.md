# Modules

> **Quick-glance index of each `ui` module.**
> The TSDoc of each module under `src/modules/<name>` records its behavior, and the docs site (`pnpm --filter ui dev`) shows it.

A module is larger than a component.
It owns a family of sub-components and hooks behind one entry point, and builds on the atomic components ([`COMPONENTS.md`](COMPONENTS.md)) and primitives.

Each module is its own entry point under `ui/modules/*`, with no bare `ui/<name>` path.
`package-exports-boundary.test.ts` holds the rule:

```ts
import { MapPlat } from 'ui/modules/map'
```

## Modules

`chart` · `chat` · `dashboard` · `form` · `grid` · `kanban` · `map` · `query` · `wysiwyg`

- `chart`: the charts on one engine, from `BarChart` to `SeatChart`.
  The props that each chart shares are in `engine/types.ts`.
- `chat`: a transcript, message bubbles, a prompt, citations into views beside the chat, a log of what an agent did, and the AG-UI adapters.
- `dashboard`: a board of tiles that a reader can move and resize, with cross-filter bindings.
- `form`: `Form`, its submit and error parts, the hooks that read its state (`useFormStatus`, `useFormSelector`), `useFormList`, and the `FormFilters` bar.
  `FormGuard` and `FormDraft` protect unsaved edits.
- `grid`: `Grid`, a data table with sort, edit, group, and export, and `useGridExportActions`.
- `kanban`: a board of columns and cards that a reader can move, with a rule for the columns that a card can enter.
- `map`: `MapPlat` and the marks that draw over it.
- `query`: `QueryBuilder`, its chips and summary, and the engine that evaluates a query.
- `wysiwyg`: `Wysiwyg`, a rich text field whose value is Markdown, and `WysiwygToolbar`.

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
