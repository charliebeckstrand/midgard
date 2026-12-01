// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { iconFix, lucideImports, readLucideNames } from '../../../scripts/source/icons'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Icon name boundary.
//
// lucide exports each icon under its own name and under the old names of the
// icon, such as `AlertTriangle` for `TriangleExclamationPoint` and `Trash2` for
// `Trash`. Two names for one icon hide that two places show the same glyph,
// and the site of lucide finds an icon only by its own name. So an import from
// `lucide-react` uses the own name of the icon. The `Icon` form of a name, such
// as `MapIcon`, passes only where the own name hides a global, such as `Map`.
//
// For each action, ui and the docs show one icon. The table in
// `scripts/source/icons.ts` gives each icon that shows an action whose icon is
// another one.

describe('icon name boundary', () => {
	const names = readLucideNames()

	const files = sourceFiles([srcDir], srcRelative)

	it('reads the names of lucide and the source of ui', () => {
		// A read that found no name would pass the case below with an empty list.
		expect(names.own.size).toBeGreaterThan(1000)

		expect(names.other.size).toBeGreaterThan(100)

		expect(files.size).toBeGreaterThan(500)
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

	it('finds an old name and an icon of the table, and passes the Icon form of a global', () => {
		const code = `import { AlertTriangle, Cog, ImageIcon, MapIcon, PencilIcon, Trash, type LucideIcon } from 'lucide-react'`

		expect(lucideImports(code).flatMap((name) => iconFix(name, names) ?? [])).toEqual([
			'AlertTriangle (use TriangleExclamationPoint)',
			'Cog (use Settings (settings))',
			'PencilIcon (use Pencil)',
		])
	})
})
