import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CATALOG_LOCALES } from 'ui/providers/locale'
import {
	argumentErrors,
	catalogText,
	extractCatalog,
	readCatalog,
	readLanguages,
	readTranslations,
	TRANSLATIONS_MODULE,
	translationsText,
	wordBreaks,
} from 'ui/scripts/intl/catalog'
import { describe, expect, it } from 'vitest'
import { CATALOG_SOURCE, LANG_DIR, SOURCE_CATALOG } from '../../scripts/intl/extract'
import { catalogs } from '../locale/catalogs'

// The source catalog holds the English default of each message of shared, and
// each translation maps the same ids to the text of its language.
// `AppProviders` gives the translations to `LocaleProvider`, over the catalogs
// of ui. This test holds the files in step, with the checks of ui:
//
//   1. The source catalog and the module that loads each translation equal
//      the output of `pnpm intl` (`scripts/intl/extract.ts`).
//   2. Each id starts with `shared.`, so no message of shared replaces a
//      message of ui or of an app.
//   3. A translation of shared is in each language that ui has a catalog for,
//      and in no other language.
//   4. Each translation has each id of the source catalog, and no other id, and
//      the catalogs of shared load it.
//   5. Each translated message parses, and it uses the same arguments as its
//      English default, of the same types.
//   6. Each English message uses the word of CONVENTIONS.md §13.9 for its idea.

const source = readCatalog(SOURCE_CATALOG)

const translations = readTranslations(LANG_DIR)

describe('intl catalog of shared', () => {
	it('matches the message descriptors of the source', async () => {
		const text = catalogText(await extractCatalog(CATALOG_SOURCE))

		expect(readFileSync(SOURCE_CATALOG, 'utf8'), 'run `pnpm intl` to write the catalog').toBe(text)
	})

	it('names each message under `shared.`', () => {
		expect(Object.keys(source).filter((id) => !id.startsWith('shared.'))).toEqual([])
	})

	it('uses the word of the table for each idea', () => {
		const messages = new Map(
			Object.entries(source).map(([id, entry]) => [id, entry.defaultMessage]),
		)

		expect(wordBreaks('shared', messages)).toEqual([])
	})

	it('loads each translation', () => {
		expect(
			readFileSync(join(LANG_DIR, TRANSLATIONS_MODULE), 'utf8'),
			'run `pnpm intl` to write the module',
		).toBe(translationsText(LANG_DIR))
	})

	it('has a translation in each language of ui, and in no other language', () => {
		expect(readLanguages(LANG_DIR)).toEqual(CATALOG_LOCALES.slice(1))
	})

	describe.each(translations)('the $language translation', ({ language, messages }) => {
		it('has each id of the source catalog, and no other id', () => {
			expect(Object.keys(messages).sort()).toEqual(Object.keys(source).sort())
		})

		it('loads in the catalogs of shared', async () => {
			const source = catalogs[language]

			expect(typeof source === 'function' ? (await source()).default : source).toEqual(messages)
		})

		it('parses each message, with the arguments of its English default', () => {
			expect(argumentErrors(source, messages)).toEqual([])
		})
	})
})
