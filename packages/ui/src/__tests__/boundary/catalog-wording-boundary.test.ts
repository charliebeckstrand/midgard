// @vitest-environment node
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readCatalog, wordBreaks } from '../../../scripts/intl/catalog'
import { srcDir } from '../helpers/walk-source'

// Catalog wording boundary.
//
// For each idea, the visible text uses one word (CONVENTIONS §13.9). The text
// that a control shows or speaks comes from the English catalog of ui. This
// test reads the catalog and fails on a word from the "Not" column of the
// English table (`wordBreaks`). The docs have no source catalog file with no
// translation, so `docs-intl-catalog-boundary.test.ts` checks the text of the
// docs from the source.

/** The English catalog of ui. */
const CATALOG = join(srcDir, 'primitives', 'intl', 'lang', 'en.json')

describe('catalog wording boundary', () => {
	const messages = new Map(
		Object.entries(readCatalog(CATALOG)).map(([id, { defaultMessage }]) => [id, defaultMessage]),
	)

	it('reads the catalog', () => {
		// A read that found no message would pass the case below with an empty list.
		expect(messages.size).toBeGreaterThan(50)
	})

	it('uses the word of the table for each idea', () => {
		const violations = wordBreaks('ui', messages)

		expect(
			violations,
			`messages with a word from the "Not" column (CONVENTIONS §13.9):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('finds each word of the "Not" column, and passes the verb of a drag', () => {
		const messages = new Map([
			['a', 'Choose a file'],
			['b', 'Pick color from screen'],
			['c', 'Dismiss'],
			['d', 'Login failed.'],
			['e', 'Log out'],
			['f', 'Picked up {item}.'],
			['g', 'To pick up an item, press Space.'],
			['h', 'Select a file'],
		])

		expect(wordBreaks('test', messages).map((fix) => fix.split(':')[0])).toEqual([
			'test a',
			'test b',
			'test c',
			'test d',
			'test e',
		])
	})
})
