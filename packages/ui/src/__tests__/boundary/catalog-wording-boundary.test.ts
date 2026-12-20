// @vitest-environment node
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { extractCatalog, readCatalog, wordBreaks } from '../../../scripts/intl/catalog'
import { srcDir } from '../helpers/walk-source'

// Catalog wording boundary.
//
// For each idea, the visible text uses one word (CONVENTIONS §13.9). The text
// that a control shows or speaks comes from the English catalog of ui. The
// text of the shell and the kit of the docs comes from their messages. This
// test reads both and fails on a word from the "Not" column of the English
// table (`wordBreaks`). The docs have no catalog file, so the test extracts
// their messages from the source. A demo in `pages/` that defines messages is
// an app of its own, so its messages are not messages of the docs.

/** The English catalog of ui. */
const CATALOG = join(srcDir, 'primitives', 'intl', 'lang', 'en.json')

/** The English messages of the docs, by id. */
async function readDocsMessages(): Promise<Map<string, string>> {
	const catalog = await extractCatalog({
		srcDir: join(srcDir, 'docs'),
		skipped: ['__tests__', 'pages'],
	})

	return new Map(Object.entries(catalog).map(([id, { defaultMessage }]) => [id, defaultMessage]))
}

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

	it('uses the word of the table for each idea in the docs', async () => {
		const docs = await readDocsMessages()

		// An extraction that found no message would pass with an empty list.
		expect(docs.size).toBeGreaterThan(50)

		const violations = wordBreaks('docs', docs)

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
