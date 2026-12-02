import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Stored-choice boundary (CONVENTIONS.md §3.13).
//
// The hydration render of a stored choice reads its cookie, and the server
// render reads the fallback (`readHydrationChoice`). Thus a reader of a stored
// choice must not put the value in the markup: the markup comes from CSS on the
// root marks, or the reader waits on `useHydrated`. Each file that reads a
// stored choice, through `useStoredChoice` or `useAppearance`, is on the list
// below with the reason that its markup does not change. The scan reads ui and
// the docs site.

/** The file that defines the hook. */
const HOME = 'hooks/use-stored-choice.ts'

/** Each file that reads a stored choice, with the reason. */
const READERS: Record<string, string> = {
	'providers/appearance/appearance.tsx':
		'it gives the values to contexts, and it writes the root marks in an effect',
	'layouts/sidebar/sidebar.tsx': 'the inline panel waits on `useHydrated` for the mode',
	'providers/appearance/appearance-settings-dialog.tsx':
		'the pickers render only in the dialog, which is closed on the server',
	'providers/appearance/appearance-sidebar-field.tsx':
		'the picker renders only in the settings dialog, which is closed on the server',
	'docs/app/sidebar-toggle.tsx': '`aria-expanded` of the sidebar toggle waits on `useHydrated`',
	'docs/app/rail-mode-field.tsx':
		'the picker renders only in the settings dialog, which is closed on the server',
	'docs/app/index-rail/use-rail-mode.ts': 'the mode waits on `useHydrated`',
	'docs/pages/providers/appearance/current-appearance.tsx': 'the text waits on `useHydrated`',
}

/** A call of a reader of a stored choice. */
const READ_CALL = /\b(?:useStoredChoice|useAppearance)\(/

/** Every source file that reads a stored choice. */
function readerFiles(): Set<string> {
	const files = new Set<string>()

	for (const [file, code] of sourceFiles([srcDir], srcRelative)) {
		if (file !== HOME && READ_CALL.test(code)) files.add(file)
	}

	return files
}

describe('stored-choice boundary', () => {
	it('finds each reader of a stored choice', () => {
		expect(READ_CALL.test('const [mode] = useStoredChoice(SIDEBAR)')).toBe(true)

		expect(READ_CALL.test('const { theme } = useAppearance()')).toBe(true)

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
