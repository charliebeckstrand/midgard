import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Stored-choice boundary (CONVENTIONS.md §3.13).
//
// `useStoredChoice` gives the fallback to the server render and the hydration
// render, so its reader can put the value in the markup. With
// `hydrateFromCookie`, as `AppearanceProvider` reads, the hydration render reads
// the cookie (`readHydrationChoice`). Thus a reader of such a choice, through
// `useAppearance`, must not put the value in the markup: the markup comes from
// CSS on the root marks, or the reader waits on `useHydrated`. The density step
// follows the same rule: the hydration render reads the step on the root, and
// the server render reads `md` (`useDensityRoot`). Each file that reads a
// stored choice, through `useStoredChoice`, `useAppearance`, or
// `useDensityStep`, is on the list below with the reason that its markup does
// not change. The scan reads ui and the docs site.

/** The files that define the hooks. */
const HOMES = new Set([
	'hooks/use-stored-choice.ts',
	'primitives/density/use-density-root.ts',
	'primitives/density/use-density-step.ts',
])

/** Each file that reads a stored choice, with the reason. */
const READERS: Record<string, string> = {
	'providers/appearance/appearance.tsx':
		'it gives the values to contexts, and it writes the root marks in an effect',
	'layouts/sidebar/sidebar.tsx': 'the mode reads the fallback until hydration (`useStoredChoice`)',
	'providers/appearance/appearance-settings-dialog.tsx':
		'the pickers render only in the dialog, which is closed on the server',
	'providers/appearance/appearance-sidebar-field.tsx':
		'the picker renders only in the settings dialog, which is closed on the server',
	'docs/app/sidebar-toggle.tsx':
		'`aria-expanded` of the sidebar toggle reads the fallback until hydration (`useStoredChoice`)',
	'docs/app/rail-mode-field.tsx':
		'the picker renders only in the settings dialog, which is closed on the server',
	'docs/app/index-rail/use-rail-mode.ts':
		'the mode reads the fallback until hydration (`useStoredChoice`)',
	'docs/pages/providers/appearance/current-appearance.tsx': 'the text waits on `useHydrated`',
	'modules/grid/use-grid-data-setup.ts':
		'the step sizes the row estimate and the scope of an overlay, which is closed on the server',
	'primitives/active-indicator/use-active-indicator-radius.ts':
		'the inline radius waits on `useHydrated`',
	'docs/kit/example/example-playground.tsx': 'the step waits on `useHydrated`',
}

/** A call of a reader of a stored choice. */
const READ_CALL = /\b(?:useStoredChoice|useAppearance|useDensityStep|useDensityRoot)\(/

/** Every source file that reads a stored choice. */
function readerFiles(): Set<string> {
	const files = new Set<string>()

	for (const [file, code] of sourceFiles([srcDir], srcRelative)) {
		if (!HOMES.has(file) && READ_CALL.test(code)) files.add(file)
	}

	return files
}

describe('stored-choice boundary', () => {
	it('finds each reader of a stored choice', () => {
		expect(READ_CALL.test('const [mode] = useStoredChoice(SIDEBAR)')).toBe(true)

		expect(READ_CALL.test('const { theme } = useAppearance()')).toBe(true)

		expect(READ_CALL.test('const step = useDensityStep(size)')).toBe(true)

		expect(READ_CALL.test("import { useAppearance } from './context'")).toBe(false)
	})

	it('lists each reader with the reason that its markup does not change', () => {
		const unlisted = [...readerFiles()].filter((file) => !(file in READERS))

		expect(
			unlisted,
			`files that read a stored choice (keep the value out of the markup, then list the file in READERS with the reason):\n  ${unlisted.join('\n  ')}`,
		).toEqual([])
	})

	it('lists only files that still read a stored choice', () => {
		const files = readerFiles()

		const stale = Object.keys(READERS).filter((file) => !files.has(file))

		expect(stale, `READERS entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})
})
