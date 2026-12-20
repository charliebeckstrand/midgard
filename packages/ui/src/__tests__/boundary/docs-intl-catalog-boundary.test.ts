// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CATALOG_LOCALES } from 'ui/providers/locale'
import { describe, expect } from 'vitest'
import type { CatalogEntry } from '../../../scripts/intl/catalog.ts'
import {
	TRANSLATIONS_MODULE,
	argumentErrors,
	catalogText,
	readCatalog,
	readLanguages,
	readTranslations,
	translationsText,
	wordBreaks,
} from '../../../scripts/intl/catalog.ts'
import {
	DOCS_LANG_DIR,
	DOCS_SOURCE_CATALOG,
	extractDocsCatalog,
} from '../../../scripts/intl/extract.ts'
import { it } from '../../docs/__tests__/helpers/extractor.ts'
import { catalogs } from '../../docs/app/catalogs.ts'
import type { ApiExtractor } from '../../docs/plugin/api.ts'

// The catalog of the docs holds the English default of each message of the
// docs, and each translation maps the same ids to the text of its language.
// The shell gives the translations to `LocaleProvider`, over the catalogs of
// ui. The source catalog file is there only when the docs have a translation,
// because only the translators read it. This test reads the catalog from the
// source, and holds the files in step, with the checks of ui:
//
//   1. With a translation, the source catalog equals the output of `pnpm intl`
//      (`scripts/intl/extract.ts`). With no translation, there is no source
//      catalog file. The module that loads each translation equals the output
//      of `pnpm intl` too.
//   2. Each id starts with `docs.`, so no message of the docs replaces a
//      message of ui.
//   3. For each idea, the English text uses one word (CONVENTIONS §13.9), as
//      `catalog-wording-boundary.test.ts` checks for ui. The test skips the
//      ids whose text comes from a name in the code, such as the name of a
//      page, a prop, or the file of an example, which the table does not cover.
//   4. Each translation of the docs is in a language that ui has a catalog
//      for, so the controls of ui show the same language. The reader can
//      choose each of these languages (`src/docs/app/language.ts`).
//   5. Each translation has each id of the source catalog, and no other id, and
//      the catalogs of the docs load it.
//   6. Each translated message parses, and it uses the same arguments as its
//      English default, of the same types.
//
// The extraction reads the files of the docs and the API of each component
// by path, not by import. Thus `vitest --changed` cannot select this test after
// a change to a demo or to a prop. `pnpm check` runs each test of the
// `boundary` project, so this test is in that project.

const translations = readTranslations(DOCS_LANG_DIR)

const source = translations.length > 0 ? readCatalog(DOCS_SOURCE_CATALOG) : {}

/** The ids whose text comes from a name in the code: a page, a prop, or the file of an example. */
const NAME_IDS = /^docs\.(?:page|prop|title)\./

// The catalog from the source. The cases share one extraction, because Vitest
// runs the cases of a file in a random order.
let extracted: Promise<Record<string, CatalogEntry>> | undefined

/** The catalog of the docs from the source, with the API data of `extractor`. */
function readExtracted(extractor: ApiExtractor): Promise<Record<string, CatalogEntry>> {
	extracted ??= extractDocsCatalog((barrel) => extractor.extract(barrel))

	return extracted
}

describe('intl catalog of the docs', () => {
	// The extraction reads the API data of each playground, so it takes the
	// TypeScript server of the extractor fixture.
	it('matches the source catalog file, which is there only with a translation', {
		timeout: 60_000,
	}, async ({ extractor }) => {
		const text = catalogText(await readExtracted(extractor))

		if (translations.length > 0) {
			expect(
				readFileSync(DOCS_SOURCE_CATALOG, 'utf8'),
				'run `pnpm intl` to write the catalog',
			).toBe(text)
		} else {
			expect(existsSync(DOCS_SOURCE_CATALOG), 'run `pnpm intl` to remove the catalog').toBe(false)
		}
	})

	it('names each message under `docs.`', { timeout: 60_000 }, async ({ extractor }) => {
		const ids = Object.keys(await readExtracted(extractor))

		expect(ids.length).toBeGreaterThan(50)

		expect(ids.filter((id) => !id.startsWith('docs.'))).toEqual([])
	})

	it('uses the word of the table for each idea', { timeout: 60_000 }, async ({ extractor }) => {
		const messages = Object.entries(await readExtracted(extractor))
			.filter(([id]) => !NAME_IDS.test(id))
			.map(([id, { defaultMessage }]) => [id, defaultMessage] as const)

		const violations = wordBreaks('docs', new Map(messages))

		expect(
			violations,
			`messages with a word from the "Not" column (CONVENTIONS §13.9):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('loads each translation', () => {
		expect(
			readFileSync(join(DOCS_LANG_DIR, TRANSLATIONS_MODULE), 'utf8'),
			'run `pnpm intl` to write the module',
		).toBe(translationsText(DOCS_LANG_DIR))
	})

	it('has a translation only in a language of ui', () => {
		expect(
			readLanguages(DOCS_LANG_DIR).filter((language) => !CATALOG_LOCALES.includes(language)),
		).toEqual([])
	})

	describe.each(translations)('the $language translation', ({ language, messages }) => {
		it('has each id of the source catalog, and no other id', () => {
			expect(Object.keys(messages).sort()).toEqual(Object.keys(source).sort())
		})

		it('loads in the catalogs of the docs', async () => {
			const source = catalogs[language]

			expect(typeof source === 'function' ? (await source()).default : source).toEqual(messages)
		})

		it('parses each message, with the arguments of its English default', () => {
			expect(argumentErrors(source, messages)).toEqual([])
		})
	})
})
