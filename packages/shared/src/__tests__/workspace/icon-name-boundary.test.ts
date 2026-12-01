import { iconFix, lucideImports, readLucideNames } from 'ui/scripts/source/icons'
import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, workspaceKey } from './roots'

// Icon name boundary (CONVENTIONS.md §5.13). An import from `lucide-react` in
// the apps, `auth`, and `shared` uses the own name of the icon, and each action
// shows one icon. `icon-name-boundary.test.ts` of ui holds the rule in ui and
// proves the readers.

describe('icon name boundary', () => {
	const names = readLucideNames()

	const files = sourceFiles(CONSUMER_ROOTS, workspaceKey)

	it('reads the names of lucide and the sources of the consumers', () => {
		// A read that found no name would pass the case below with an empty list.
		expect(names.own.size).toBeGreaterThan(1000)

		expect(files.size).toBeGreaterThan(100)
	})

	it('imports each icon by its own name, and one icon for each action', () => {
		const violations = [...files].flatMap(([file, code]) =>
			lucideImports(code).flatMap((name) => {
				const fix = iconFix(name, names)

				return fix === undefined ? [] : [`${file}: ${fix}`]
			}),
		)

		expect(
			violations,
			`icons with another name or another icon. Import the icon that each line names:\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
