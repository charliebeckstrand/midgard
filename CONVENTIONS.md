# CONVENTIONS.md

> Toolchain defaults: [Turborepo](https://turborepo.dev/docs), [Next.js](https://nextjs.org/docs/app), [Biome](https://biomejs.dev), [TypeScript](https://www.typescriptlang.org/tsconfig), [Vitest](https://vitest.dev).

Each clause is a guideline: the rule in a few sentences.
A rule that a gate holds keeps a short statement and the name of the gate.
The reasons, the exemptions, and the reach of the scan stay in the header of the gate, and its failure message gives the fix.

## Sections

Each section is one or more rule files in [`.claude/rules/conventions/`](.claude/rules/conventions).
A section with one file is a file at the top of that folder, such as `routing.md`.
A section with more than one file is a folder, such as `styling/`.
Each file in the folder has the name of its reader, such as `ui.md`.
The documentation folder also holds §13, the docs site, in `site.md`.
The heading of each file gives the number of its section, such as `## 5. Styling`.
Each clause keeps its number, so a citation such as `CONVENTIONS §10.3` names the clause in a file of §10.
Claude Code loads a rule file when the Read, Edit, or Write tool opens a file that matches the paths of the rule.
`cat` or `head` on one such file also loads it.
A search, or a change with `sed`, does not load a rule file.
A file with no paths loads in each session.
The `paths` list at the top of each file is the one record of the files that load it.
A clause that applies to only some files of its section goes in a file of the section with narrower paths, such as `components/ui.md`.

Put a new clause in the file of its section whose paths match the files that the clause applies to.
When no file matches them, add a pattern to the paths, or add a file to the section.
`citation-boundary.test.ts` holds that each citation names a clause that exists, and that each clause is in a file of its section.

| Section | Files |
|---|---|
| §1 Workspace | [`workspace.md`](.claude/rules/conventions/workspace.md) |
| §2 Routing | [`routing.md`](.claude/rules/conventions/routing.md) |
| §3 Components | [`components/shared.md`](.claude/rules/conventions/components/shared.md), [`components/ui.md`](.claude/rules/conventions/components/ui.md) |
| §4 TypeScript | [`typescript/shared.md`](.claude/rules/conventions/typescript/shared.md), [`typescript/props.md`](.claude/rules/conventions/typescript/props.md) |
| §5 Styling | [`styling/shared.md`](.claude/rules/conventions/styling/shared.md), [`styling/ui.md`](.claude/rules/conventions/styling/ui.md), [`styling/apps.md`](.claude/rules/conventions/styling/apps.md) |
| §6 State & data | [`state.md`](.claude/rules/conventions/state.md) |
| §7 Forms | [`forms.md`](.claude/rules/conventions/forms.md) |
| §8 Naming | [`naming/code.md`](.claude/rules/conventions/naming/code.md), [`naming/agents.md`](.claude/rules/conventions/naming/agents.md) |
| §9 Imports | [`imports.md`](.claude/rules/conventions/imports.md) |
| §10 Testing | [`testing/shared.md`](.claude/rules/conventions/testing/shared.md), [`testing/browser.md`](.claude/rules/conventions/testing/browser.md), [`testing/compiler.md`](.claude/rules/conventions/testing/compiler.md) |
| §11 Environment | [`environment.md`](.claude/rules/conventions/environment.md) |
| §12 Documentation | [`documentation/shared.md`](.claude/rules/conventions/documentation/shared.md), [`documentation/markdown.md`](.claude/rules/conventions/documentation/markdown.md) |
| §13 Docs site | [`documentation/site.md`](.claude/rules/conventions/documentation/site.md) |

---

**See also:** [CLAUDE.md](CLAUDE.md), [STE.md](STE.md), [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md).
