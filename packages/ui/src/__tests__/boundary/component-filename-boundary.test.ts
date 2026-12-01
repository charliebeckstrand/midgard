import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkFolder, listLeafFolders } from '../helpers/filename-rules'
import { srcDir } from '../helpers/walk-source'

// Enforces the file-naming convention documented in CONVENTIONS.md §3.3
// for the components, structure, and primitives trees. Feature modules follow the same grammar plus the
// engine layout, enforced by `module-filename-boundary.test.ts`.
//
// Every `.ts` / `.tsx` file in a component folder must be one of:
//
//   - the main component file:   `<folder>.tsx`
//   - a prefixed sub-file:       `<folder>-<part>.tsx` (or singular stem when folder is plural)
//   - a prefixed hook:           `use-<folder>.ts(x)` or `use-<folder>-<hook>.ts(x)`
//                                (singular stem also accepted when folder is plural).
//                                In a primitive, `use-<hook>-<folder>.ts(x)` is also
//                                accepted: `use-initial-focus.ts` in `primitives/focus`.
//   - a permitted bare file:     `index.ts(x)`, `types.ts`, `context.ts(x)`, `slots.ts(x)`,
//                                `variants.ts`
//
// In addition, every component / hook file must export a symbol whose
// PascalCase (or `useCamelCase`) form matches its kebab-case filename:
// `badge-removable.tsx` exports `BadgeRemovable`, `use-tag-input-keyboard.ts`
// exports `useTagInputKeyboard`. A hook file can add words before or after
// the stem: `use-query-value.ts` can export `useDeferredQueryValue`. The
// stem leaves out the unit that the folder names, except in a primitive
// (`hook-file-boundary.test.ts` holds that rule). Catches
// the case where a file is renamed but its exported component or hook keeps
// the old, now-divergent name.

const componentsDir = join(srcDir, 'components')

const structureDir = join(srcDir, 'structure')

const primitivesDir = join(srcDir, 'primitives')

// The files below are deliberate exemptions. Their exports (`Field`, `Label`,
// `Description`, `Message`, `Legend`, `DescriptionTerm`, and
// `DescriptionDetails`) are public API, and the apps and `packages/shared`
// import them. A rename of an export is a breaking change, so these names stay.
// Do not add a new file to this list. Fix the file or fix the export.
const ALLOWLIST = new Set([
	'description-list/description-details.tsx',
	'description-list/description-term.tsx',
	'fieldset/description.tsx',
	'fieldset/field.tsx',
	'fieldset/label.tsx',
	'fieldset/legend.tsx',
	'fieldset/message.tsx',
])

describe('component filename boundary', () => {
	const violations = [componentsDir, structureDir, primitivesDir].flatMap((root) =>
		listLeafFolders(root).flatMap((folder) =>
			checkFolder(folder, basename(folder), root, { suffix: root === primitivesDir }),
		),
	)

	const newViolations = violations.filter((violation) => !ALLOWLIST.has(violation.path))

	const violationPaths = new Set(violations.map((violation) => violation.path))

	const staleEntries = [...ALLOWLIST].filter((path) => !violationPaths.has(path))

	it('every component file matches the filename convention', () => {
		expect(
			newViolations,
			`filename violation(s) in packages/ui/src/{components,structure,primitives} (see CONVENTIONS.md §3.3). Rename the file to a form of the folder name, or rename the export to match the file. Do not add the file to ALLOWLIST:\n${newViolations
				.map((violation) => `  ${violation.path}\n    ${violation.reason}`)
				.join('\n')}`,
		).toEqual([])
	})

	it('the allowlist does not contain stale entries', () => {
		expect(
			staleEntries,
			`stale allowlist entry/ies (file no longer exists or no longer violates). Remove them from ALLOWLIST:\n${staleEntries
				.map((path) => `  ${path}`)
				.join('\n')}`,
		).toEqual([])
	})
})
