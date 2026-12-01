import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, workspaceKey } from './roots'

// Panel close boundary (CONVENTIONS.md §5.13). The X close of a Dialog, a
// Drawer, a Sheet, or a CommandPalette comes from the `closable` prop of its
// header, so the apps, `auth`, and `shared` build no X close by hand.
// `panel-close-boundary.test.ts` of ui gives the reason, holds the rule in ui,
// and proves the pattern.

/** A close control of a panel that holds the X icon of lucide. */
const HAND_X =
	/<(Dialog|Drawer|Sheet|CommandPalette)Close\b[^>]*(?<!\/)>(?:(?!<\/\1Close>)[\s\S])*?<X\s*\/>/g

describe('panel close boundary', () => {
	const files = sourceFiles(CONSUMER_ROOTS, workspaceKey)

	it('reads the sources of the consumers', () => {
		// A walk that read no file would pass the case below with an empty list.
		expect(files.size).toBeGreaterThan(100)
	})

	it('builds no X close by hand', () => {
		const violations = [...files].flatMap(([file, code]) =>
			[...code.matchAll(HAND_X)].map(([, family]) => `${file}: ${family}Close with an X icon`),
		)

		expect(violations, 'give the header `closable` in place of the X close').toEqual([])
	})
})
