# CONVENTIONS.md

> Toolchain defaults: [Turborepo](https://turborepo.dev/docs), [Next.js](https://nextjs.org/docs/app), [Biome](https://biomejs.dev), [TypeScript](https://www.typescriptlang.org/tsconfig), [Vitest](https://vitest.dev).

A rule that a gate holds keeps a short statement and the name of the gate. The reasons, the exemptions, and the reach of the scan stay in the header of the gate, and its failure message gives the fix.

## Sections

Each section is a rule file in [`.claude/rules/conventions/`](.claude/rules/conventions). Each clause keeps its number, so a citation such as `CONVENTIONS §10.3` names the clause in the file of §10. Claude Code loads a rule file when it reads or edits a file that matches the paths of the rule. A file with no paths loads in each session. Another reader opens the file of the section.

Put a new clause in the file of its section. When the clause applies to files that the paths do not match, add a pattern to the paths. `citation-boundary.test.ts` holds that each citation names a clause that exists.

| Section | File | Loads on |
|---|---|---|
| §1 Workspace | [`01-workspace.md`](.claude/rules/conventions/01-workspace.md) | each session |
| §2 Routing | [`02-routing.md`](.claude/rules/conventions/02-routing.md) | `apps/**` |
| §3 Components | [`03-components.md`](.claude/rules/conventions/03-components.md) | `packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**`, `apps/*/{app,src}/**`, `packages/shared/src/**` |
| §4 TypeScript | [`04-typescript.md`](.claude/rules/conventions/04-typescript.md) | `**/*.{ts,tsx,mts,cts}` |
| §5 Styling | [`05-styling.md`](.claude/rules/conventions/05-styling.md) | `packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**`, `apps/*/{app,src}/**`, `packages/shared/src/**`, `**/*.css` |
| §6 State & data | [`06-state-data.md`](.claude/rules/conventions/06-state-data.md) | `apps/**`, `packages/{auth,shared}/**` |
| §7 Forms | [`07-forms.md`](.claude/rules/conventions/07-forms.md) | `packages/ui/src/{components,modules,primitives}/**`, `apps/*/{app,src}/**`, `packages/shared/src/**` |
| §8 Naming | [`08-naming.md`](.claude/rules/conventions/08-naming.md) | `**/*.{ts,tsx,mts,cts}` |
| §9 Imports | [`09-imports.md`](.claude/rules/conventions/09-imports.md) | `**/*.{ts,tsx,mts,cts}` |
| §10 Testing | [`10-testing.md`](.claude/rules/conventions/10-testing.md) | `**/__tests__/**`, `**/__benchmarks__/**`, `**/*.test.{ts,tsx}`, `**/vitest*.{ts,mts}`, `.biome/plugins/**` |
| §11 Environment | [`11-environment.md`](.claude/rules/conventions/11-environment.md) | `apps/**`, `packages/{auth,shared}/**`, `packages/ui/src/**`, `packages/ui/styles/**`, `**/.env*`, `.browserslistrc` |
| §12 Documentation | [`12-documentation.md`](.claude/rules/conventions/12-documentation.md) | `**/*.md`, `**/*.{ts,tsx,mts,cts}` |
| §13 Docs site | [`13-docs-site.md`](.claude/rules/conventions/13-docs-site.md) | `packages/ui/src/docs/**` |

---

**See also:** [CLAUDE.md](CLAUDE.md), [STE.md](STE.md), [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md).
