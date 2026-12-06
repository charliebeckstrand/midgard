# Audit part: ui

This part of the [`audit`](SKILL.md) skill gives the lists of `packages/ui`.
The [`assess`](../assess/SKILL.md) skill uses them too.
They live here and not in `packages/ui`, because no file of `ui` names a consumer (CONVENTIONS.md §1.3).

## 1. Unit

A unit of `ui` is the source files in its folder, each recipe file named for it under `packages/ui/src/recipes` (such as `kata/accordion.ts` and `kiso/kokkaku/accordion.ts`), and its docs page folder `packages/ui/src/docs/pages/<tier>/<unit>`.

## 2. Files

In an `area` or `class` audit, leave out the demo tree (`packages/ui/src/docs/pages`), because the verifier reads the demos as a consumer root.
Keep it when the area is the demo tree.
In a `unit` audit, keep the docs page folder of the unit.
It stays a consumer root for each other unit.

## 3. Intent sources

`CONVENTIONS.md` §3, §4, §5, §7, §10.7, §10.8, §11.3, and §12.1; `packages/ui/REFERENCE.md` §2; the ARIA Authoring Practices pattern of each role; and the TSDoc, the comments, and the tests of the code.

## 4. Consumer roots

Each folder under `apps/`, `packages/ui/src/docs` (the pages, the kit, and the app), `packages/ui/src/modules`, `packages/ui/src/layouts`, and the shipped defaults of each component.
`packages/ui/src/__tests__` is a test root (`rubric` §3).

## 5. Record folder

`packages/ui/docs/audits` ([`CONVENTIONS.md`](../../../CONVENTIONS.md) §12.3).
