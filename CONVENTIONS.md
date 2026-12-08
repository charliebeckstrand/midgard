# CONVENTIONS.md

> Toolchain defaults: [Turborepo](https://turborepo.dev/docs), [Next.js](https://nextjs.org/docs/app), [Biome](https://biomejs.dev), [TypeScript](https://www.typescriptlang.org/tsconfig), [Vitest](https://vitest.dev).

Each clause is a guideline: the rule in a few sentences.
A rule that a gate holds keeps a short statement and the name of the gate.
The reasons, the exemptions, and the reach of the scan stay in the header of the gate, and its failure message gives the fix.

## Sections

Each section is one or more rule files in [`.claude/rules/conventions/`](.claude/rules/conventions).
The name of each file starts with the number of its section, such as `03-` for §3.
Each clause keeps its number, so a citation such as `CONVENTIONS §10.3` names the clause in a file of §10.
Claude Code loads a rule file when it reads or edits a file that matches the paths of the rule.
A file with no paths loads in each session.
The `paths` list at the top of each file is the one record of the files that load it.
A clause that applies to only some files of its section goes in a file of the section with narrower paths, such as `03-components-ui.md`.
Thus a session that reads an app file does not load the clauses for the source of `ui`.
Another reader opens the files of the section.

Put a new clause in the file of its section whose paths match the files that the clause applies to.
When no file matches them, add a pattern to the paths, or add a file to the section.
`citation-boundary.test.ts` holds that each citation names a clause that exists, and that each clause is in a file of its section.

| Section | Files |
|---|---|
| §1 Workspace | [`01-workspace.md`](.claude/rules/conventions/01-workspace.md) |
| §2 Routing | [`02-routing.md`](.claude/rules/conventions/02-routing.md) |
| §3 Components | [`03-components.md`](.claude/rules/conventions/03-components.md), [`03-components-ui.md`](.claude/rules/conventions/03-components-ui.md) |
| §4 TypeScript | [`04-typescript.md`](.claude/rules/conventions/04-typescript.md), [`04-typescript-props.md`](.claude/rules/conventions/04-typescript-props.md) |
| §5 Styling | [`05-styling.md`](.claude/rules/conventions/05-styling.md), [`05-styling-ui.md`](.claude/rules/conventions/05-styling-ui.md), [`05-styling-apps.md`](.claude/rules/conventions/05-styling-apps.md) |
| §6 State & data | [`06-state-data.md`](.claude/rules/conventions/06-state-data.md) |
| §7 Forms | [`07-forms.md`](.claude/rules/conventions/07-forms.md) |
| §8 Naming | [`08-naming.md`](.claude/rules/conventions/08-naming.md), [`08-naming-claude.md`](.claude/rules/conventions/08-naming-claude.md) |
| §9 Imports | [`09-imports.md`](.claude/rules/conventions/09-imports.md) |
| §10 Testing | [`10-testing.md`](.claude/rules/conventions/10-testing.md), [`10-testing-browser.md`](.claude/rules/conventions/10-testing-browser.md), [`10-testing-compiler.md`](.claude/rules/conventions/10-testing-compiler.md) |
| §11 Environment | [`11-environment.md`](.claude/rules/conventions/11-environment.md) |
| §12 Documentation | [`12-documentation.md`](.claude/rules/conventions/12-documentation.md), [`12-documentation-markdown.md`](.claude/rules/conventions/12-documentation-markdown.md) |
| §13 Docs site | [`13-docs-site.md`](.claude/rules/conventions/13-docs-site.md) |

---

**See also:** [CLAUDE.md](CLAUDE.md), [STE.md](STE.md), [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md).
