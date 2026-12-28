# Scripts

> **Scope:** the Node scripts of `ui`, and the rule that keeps them runnable.
> The commands that run them are in [`../REFERENCE.md`](../REFERENCE.md) §4.

| Folder | Command | Job |
|---|---|---|
| `coverage/` | `pnpm coverage:merge` | Merges the coverage reports of the shards into one Cobertura report. |
| `docs/` | `pnpm docs:preview`, `pnpm docs:bench`, `pnpm docs:parity`, `pnpm docs:shoot`, `pnpm docs:compare` | Serves the docs build, also in production. Measures its load time, and compares the computed style of two builds. Takes screenshots of the docs app, and compares two sets of screenshots ([`inspect`](../../../.claude/skills/inspect/SKILL.md) skill). |
| `fonts/` | `pnpm fonts` | Builds the font files and `src/fonts/fonts.css` from the source fonts in `fonts/`. |
| `intl/` | `pnpm intl` | Extracts the English catalogs. `catalog.ts` and `loader.ts` are also entry points of the package. |
| `source/` | None | The readers of the boundary tests: the walk, the TypeScript server, the hooks, the icons, STE, the cadence, and the breakpoint classes of `styles/tailwind.css`. The folder is also an entry point of the package. Another package can use the readers on its own source. |
| `ste/` | `pnpm ste:report` | Lists the comments of the source that break the sentence cap ([STE.md](../../../STE.md) rule 6). |

A script of `ui` is in `scripts/<group>/`, with one folder for each group of scripts.
Thus `docs:bench` runs `scripts/docs/bench.ts`, and `pnpm intl` runs `scripts/intl/extract.ts`.
No script file is at the top of `scripts/`.
Node runs each script with its own type stripping, with no other runner.
Node adds no extension to a specifier and loads no index of a folder.
Thus each relative import that a script reaches at run time names its `.ts` file in full, and a script reaches no `.tsx` file.
The walk also reaches files in `src`, such as `server/root-marks.ts`.
`node-scripts-boundary.test.ts` holds the rule, also for each Tailwind plugin that `ui/tailwind.css` loads.

`source/breakpoint-classes.ts` lists the breakpoint classes that `styles/tailwind.css` names for Tailwind.
`inline-breakpoint-classes-boundary.test.ts` holds that list to the classes that Tailwind builds.

---

**See also:** [`../REFERENCE.md`](../REFERENCE.md), [`../../../.github/workflows/README.md`](../../../.github/workflows/README.md).
