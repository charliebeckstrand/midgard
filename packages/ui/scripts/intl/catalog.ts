/**
 * The extraction and the checks of a message catalog. Each package that
 * translates its text uses them. The `intl` script of a package writes its
 * source catalog with {@link extractCatalog} and {@link catalogText}, and its
 * catalog test reads the files with {@link readCatalog} and
 * {@link readTranslations}. The test checks each translation with
 * {@link argumentErrors} and the English text with {@link wordBreaks}.
 *
 * A source catalog, `en.json`, holds the id, the English default, and the
 * description of each message, for the translators. Each translation,
 * `<language>.json`, maps the same ids to the text of its language.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { extract } from '@formatjs/cli-lib'
import { TYPE, parse } from '@formatjs/icu-messageformat-parser'
import { isStructurallySame } from '@formatjs/icu-messageformat-parser/manipulator.js'
import { printAST } from '@formatjs/icu-messageformat-parser/printer.js'

/** The attributes, props, and object properties that carry text for a person. */
export const TEXT_ATTRIBUTES: ReadonlySet<string> = new Set([
	'alt',
	'aria-braillelabel',
	'aria-brailleroledescription',
	'aria-description',
	'aria-label',
	'aria-placeholder',
	'aria-roledescription',
	'aria-valuetext',
	'body',
	'children',
	'colorName',
	'content',
	'description',
	'detail',
	'label',
	'labels',
	'placeholder',
	'sizeName',
	'subtitle',
	'summary',
	'text',
	'title',
	'yName',
])

/** The name of a prop that takes text, such as `emptyLabel`. */
const TEXT_PROP = /(?:Label|Title|Header|Placeholder|Description|Detail|Text)$/

/** Tells if an attribute, a prop, or a property named `name` carries text for a person. */
export function isTextName(name: string): boolean {
	return TEXT_ATTRIBUTES.has(name) || TEXT_PROP.test(name)
}

/** One message of the source catalog: the English default and the note for the translator. */
export type CatalogEntry = { defaultMessage: string; description?: string }

/** The source of a catalog: the source folder of a package and the folders it skips. */
export type CatalogSource = {
	/** The absolute path of the source folder. */
	srcDir: string
	/** The names of the folders that hold no message, such as `__tests__`. */
	skipped: readonly string[]
}

/** One translation: its language subtag and its messages by id. */
export type Translation = { language: string; messages: Record<string, string> }

// The source files under `srcDir`, minus the skipped folders.
async function sourceFiles({ srcDir, skipped }: CatalogSource): Promise<string[]> {
	const entries = await readdir(srcDir, { recursive: true, withFileTypes: true })

	return entries
		.filter(
			(entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts'),
		)
		.map((entry) => join(entry.parentPath, entry.name))
		.filter(
			(path) =>
				!relative(srcDir, path)
					.split('/')
					.some((part) => skipped.includes(part)),
		)
}

/** Reads each message descriptor of the source into the catalog, keyed by id. */
export async function extractCatalog(source: CatalogSource): Promise<Record<string, CatalogEntry>> {
	const json = await extract(await sourceFiles(source), { throws: true })

	return JSON.parse(json) as Record<string, CatalogEntry>
}

/** The text of a catalog file: the ids in sorted order, tab indents, and a final newline. */
export function catalogText(catalog: Record<string, unknown>): string {
	const sorted = Object.fromEntries(
		Object.entries(catalog).toSorted(([a], [b]) => (a < b ? -1 : 1)),
	)

	return `${JSON.stringify(sorted, null, '\t')}\n`
}

/** Reads the source catalog at `path`. */
export function readCatalog(path: string): Record<string, CatalogEntry> {
	return JSON.parse(readFileSync(path, 'utf8')) as Record<string, CatalogEntry>
}

/** The languages of the translations in `langDir`, in name order: the name of each JSON file but the source catalog, `en.json`. */
export function readLanguages(langDir: string): string[] {
	return readdirSync(langDir)
		.filter((file) => file.endsWith('.json') && file !== 'en.json')
		.map((file) => file.replace(/\.json$/, ''))
		.toSorted()
}

/** Reads each translation in `langDir`, in the order of {@link readLanguages}. */
export function readTranslations(langDir: string): Translation[] {
	return readLanguages(langDir).map((language) => ({
		language,
		messages: JSON.parse(readFileSync(join(langDir, `${language}.json`), 'utf8')) as Record<
			string,
			string
		>,
	}))
}

/** The name of the module that loads each translation of a catalog folder ({@link translationsText}). */
export const TRANSLATIONS_MODULE = 'index.ts'

/** A language subtag, the name of a translation. The catalogs of a locale go by its language subtag. */
const LANGUAGE = /^[a-z]{2,3}$/

/**
 * The text of the module that loads each translation in `langDir`. Its
 * `languages` holds the language subtag of each translation, and its
 * `translations` holds the loader of each language, by language subtag. A
 * loader is a dynamic import, so a bundle puts each translation in a chunk of
 * its own, and a page loads only the language that it shows. The `intl`
 * script of a package writes the module, so a new translation needs no import
 * by hand. It throws for a file name that is not a language subtag.
 */
export function translationsText(langDir: string): string {
	const languages = readLanguages(langDir)

	for (const language of languages) {
		if (!LANGUAGE.test(language)) {
			throw new Error(
				`intl: name the translation ${language}.json by a language subtag, such as fr.json`,
			)
		}
	}

	return [
		'// `pnpm intl` writes this module from the translations in this folder.',
		'',
		'/** The language subtag of each translation, in name order. */',
		`export const languages = [${languages.map((language) => `'${language}'`).join(', ')}] as const`,
		'',
		'/** The loader of the messages of each translation, by language subtag. */',
		// A folder with no translation gets an empty object on one line, as the formatter writes it.
		...(languages.length === 0
			? ['export const translations = {}']
			: [
					'export const translations = {',
					...languages.map((language) => `\t${language}: () => import('./${language}.json'),`),
					'}',
				]),
		'',
	].join('\n')
}

/**
 * The problems of a translation, one for each message that does not parse or
 * that does not use the arguments of its English default, of the same types.
 * An id that the source catalog does not have is skipped, because the id check
 * reports it.
 */
export function argumentErrors(
	source: Record<string, CatalogEntry>,
	messages: Record<string, string>,
): string[] {
	const errors: string[] = []

	for (const [id, message] of Object.entries(messages)) {
		const entry = source[id]

		if (!entry) continue

		try {
			const { success, error } = isStructurallySame(parse(entry.defaultMessage), parse(message))

			if (!success) errors.push(`${id}: ${error?.message}`)
		} catch (error) {
			errors.push(`${id}: ${(error as Error).message}`)
		}
	}

	return errors
}

/**
 * `text` as an ICU message with no argument, such as the text of a demo of the
 * docs. The printer of FormatJS writes it, so {@link parsePlainMessage} gives
 * `text` back.
 */
export function formatPlainMessage(text: string): string {
	return formatValueMessage([text])
}

/** The text of an ICU message with no argument. It throws for an argument or a tag. */
export function parsePlainMessage(message: string): string {
	return parseValueMessage(message)
		.map((part) => {
			if (typeof part !== 'string') {
				throw new Error(`the message "${message}" holds an argument or a tag`)
			}

			return part
		})
		.join('')
}

/**
 * One part of a message whose arguments are plain values, such as
 * `{count} stops`: a text, or the name of an argument.
 */
export type MessagePart = string | { name: string }

/**
 * The ICU message of `parts`. The printer of FormatJS writes it, so
 * {@link parseValueMessage} gives `parts` back.
 */
export function formatValueMessage(parts: readonly MessagePart[]): string {
	return printAST(
		parts.map((part) =>
			typeof part === 'string'
				? { type: TYPE.literal, value: part }
				: { type: TYPE.argument, value: part.name },
		),
	)
}

/**
 * The parts of an ICU message whose arguments are plain values. It throws for
 * an argument with a type, such as a plural, and for a tag.
 */
export function parseValueMessage(message: string): MessagePart[] {
	return parse(message).map((element) => {
		if (element.type === TYPE.literal) return element.value

		if (element.type === TYPE.argument) return { name: element.value }

		throw new Error(`the message "${message}" holds an argument with a type or a tag`)
	})
}

/**
 * Each word of the "Not" column of the English table in CONVENTIONS.md §13.9,
 * and the word to use. "Pick up" is the verb of a drag, not of a selection, so
 * it passes.
 */
const NOT_WORDS: readonly (readonly [RegExp, string])[] = [
	[/\b(?:choose|chooses|chose|chosen)\b/i, 'Select'],
	[/\bpick(?:s|ed)?\b(?!\s+up\b)/i, 'Select'],
	[/\bdismiss(?:es|ed)?\b/i, 'Close'],
	[/\babort(?:s|ed)?\b/i, 'Cancel'],
	[/\blog(?:ged)?[\s-]?(?:in|out)\b|\blog(?:in|out)\b/i, 'Sign in, Sign out'],
	[/\be-mail\b/i, 'Email'],
	[/\bterms and conditions\b/i, 'Terms of service'],
]

/**
 * Each English message in `messages` that uses a word of the "Not" column of
 * CONVENTIONS.md §13.9, as a fix that starts with `name` and the id.
 */
export function wordBreaks(name: string, messages: ReadonlyMap<string, string>): string[] {
	return [...messages].flatMap(([id, text]) =>
		NOT_WORDS.filter(([word]) => word.test(text)).map(
			([, use]) => `${name} ${id}: "${text}" (use ${use})`,
		),
	)
}
