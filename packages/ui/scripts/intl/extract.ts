/**
 * Writes the source catalog of ui, `src/primitives/intl/lang/en.json`, and the
 * source catalog of the docs app, `src/docs/lang/en.json`, from the message
 * descriptors in the source. It also writes the module that imports each
 * translation in each folder, `index.ts`.
 *
 * Run `pnpm intl` after you add, change, or remove a message. A catalog holds
 * the id, the English default, and the description of each message, for the
 * translators. Each translation in the folder of a catalog maps the same ids
 * to the text of its language. The test `intl-catalog-boundary.test.ts`
 * compares the catalog of ui with the output of this script, and each
 * translation with the catalog. The test `docs-intl-catalog-boundary.test.ts`
 * does the same for the docs. The extraction and the checks are in
 * `catalog.ts`, which the other packages also use.
 *
 * The docs app has a source catalog only when `src/docs/lang` holds a
 * translation, because only the translators read it. With no translation, the
 * script removes the file. The English text of the docs comes from the source.
 */

import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAst } from 'vite'
import { createApiExtractor } from '../../src/docs/plugin/api.ts'
import { demoEntries } from '../../src/docs/plugin/demo-text.ts'
import type { Extract } from '../../src/docs/plugin/fields.ts'
import { fieldEntries } from '../../src/docs/plugin/fields.ts'
import { pageEntries, tabEntries, titleEntries } from '../../src/docs/plugin/titles.ts'
import type { CatalogEntry, CatalogSource } from './catalog.ts'
import {
	TRANSLATIONS_MODULE,
	catalogText,
	extractCatalog,
	readLanguages,
	translationsText,
} from './catalog.ts'

const SRC_DIR = fileURLToPath(new URL('../../src', import.meta.url))

/** The directory of the catalog and of the translations. */
export const LANG_DIR = join(SRC_DIR, 'primitives', 'intl', 'lang')

/** The source catalog, in English. */
export const SOURCE_CATALOG = join(LANG_DIR, 'en.json')

/**
 * The source of the catalog of ui. The tests, the benchmarks, and the docs app
 * hold no message of ui. The docs app has a catalog of its own, so its
 * messages do not ship with the library.
 */
export const CATALOG_SOURCE: CatalogSource = {
	srcDir: SRC_DIR,
	skipped: ['__tests__', '__benchmarks__', 'docs'],
}

const DOCS_DIR = join(SRC_DIR, 'docs')

/** The directory of the catalog of the docs app and of its translations. */
export const DOCS_LANG_DIR = join(DOCS_DIR, 'lang')

/** The source catalog of the docs app, in English. It is there only when the docs have a translation. */
export const DOCS_SOURCE_CATALOG = join(DOCS_LANG_DIR, 'en.json')

/**
 * The source of the catalog of the docs app. The tests hold no message of the
 * docs. A demo in `pages/` that defines messages is an app of its own: it
 * gives their translations in a `lang` folder beside it, so they are not
 * messages of the docs.
 */
export const DOCS_CATALOG_SOURCE: CatalogSource = {
	srcDir: DOCS_DIR,
	skipped: ['__tests__', 'pages'],
}

/**
 * The catalog of the docs app: the message descriptors of its source, the
 * common name of each page, which comes from its component name, the title of
 * each example, which comes from a file name, the name of each tab, which
 * comes from the `TABS` of a page, the label and the options of each field of
 * a playground, which come from the API data of its component, and each text
 * of a demo, which comes from a literal in `pages/` or in `data/`. A page
 * name, a title, a tab name, a field, and a demo text have no descriptor.
 *
 * @param extract - Reads the API data of a barrel. A test gives the extractor
 * that it already has. When you give none, the function starts an API
 * extractor of its own and closes it at the end.
 */
export async function extractDocsCatalog(extract?: Extract): Promise<Record<string, CatalogEntry>> {
	if (!extract) {
		const extractor = createApiExtractor(join(SRC_DIR, '..'))

		try {
			return await extractDocsCatalog((barrel) => extractor.extract(barrel))
		} finally {
			extractor.close()
		}
	}

	const [messages, titles, tabs, fields, demos] = await Promise.all([
		extractCatalog(DOCS_CATALOG_SOURCE),
		titleEntries(DOCS_DIR, parseAst),
		tabEntries(DOCS_DIR, parseAst),
		fieldEntries(DOCS_DIR, parseAst, extract),
		demoEntries(DOCS_DIR, parseAst),
	])

	return {
		...messages,
		...pageEntries(DOCS_DIR),
		...titles,
		...tabs,
		...fields,
		...demos,
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	await writeFile(SOURCE_CATALOG, catalogText(await extractCatalog(CATALOG_SOURCE)))

	if (readLanguages(DOCS_LANG_DIR).length > 0) {
		await writeFile(DOCS_SOURCE_CATALOG, catalogText(await extractDocsCatalog()))
	} else {
		await rm(DOCS_SOURCE_CATALOG, { force: true })
	}

	for (const langDir of [LANG_DIR, DOCS_LANG_DIR]) {
		await writeFile(join(langDir, TRANSLATIONS_MODULE), translationsText(langDir))
	}
}
