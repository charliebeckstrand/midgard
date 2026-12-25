import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import {
	SOURCES_FILE,
	SOURCE_DIRS,
	appEntries,
	graphSources,
	sourcesText,
} from '../../scripts/sources/css'

// `scripts/sources/css.ts` writes the Tailwind sources of `shared` and
// `ui` for each app: each file of the import graph of the app, from esbuild. A
// file that the list does not have loses its classes in production only,
// because `next dev` scans all of `ui/src`. This test walks the graph again
// with no bundler: it reads each import of each module and resolves it as Node
// does. The list in `app/sources.css` must hold the same files as that walk.
// The file also takes out the breakpoint classes that the app cannot make. A
// class that it takes out by mistake is lost in production only, too. This test
// makes each breakpoint class of the app again, from the recipes that the walk
// reaches and the breakpoint maps in the syntax trees of the app. The file must
// take out none of them.
// The test reads the apps, `ui/src`, and the stylesheet of `ui`, so they are
// inputs of the test tasks of this package (`turbo.json`).

const APPS_DIR = fileURLToPath(new URL('../../../../apps', import.meta.url))

const APPS = readdirSync(APPS_DIR).filter((name) =>
	existsSync(join(APPS_DIR, name, 'package.json')),
)

/** A comment, which can hold an example import. */
const COMMENT = /\/\*[\s\S]*?\*\/|(?<![:'"`\\])\/\/.*$/gm

/** A static import or re-export of values, with its specifier. A type-only one is erased. */
const STATIC_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"`;]*?\bfrom\s*)?(['"])([^'"]+)\1/gm

/** A dynamic import with a literal path: a string, or a template with no substitution. */
const DYNAMIC_IMPORT = /\bimport\(\s*(['"`])([^'"`$]+)\1\s*\)/g

/** A source module that a worker or an asset URL names. */
const URL_REFERENCE =
	/new URL\(\s*(['"])(\.{1,2}\/[^'"]+\.[cm]?[jt]sx?)\1\s*,\s*import\.meta\.url\s*\)/g

const FOLLOWED = /^(?:shared|ui)(?:\/|$)/

const SOURCE_FILE = /\.[cm]?[jt]sx?$/

const RELATIVE_CANDIDATES = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']

function specifiers(text: string): string[] {
	const code = text.replace(COMMENT, '')

	return [STATIC_IMPORT, DYNAMIC_IMPORT, URL_REFERENCE].flatMap((pattern) =>
		[...code.matchAll(pattern)].map((match) => match[2] ?? ''),
	)
}

/** The file that an import of `from` names, or `undefined` for a package that the graph does not follow. */
function resolveImport(from: string, specifier: string): string | undefined {
	if (specifier.startsWith('.')) {
		const base = resolve(dirname(from), specifier)

		const file = RELATIVE_CANDIDATES.map((suffix) => base + suffix).find(
			(candidate) => SOURCE_FILE.test(candidate) && existsSync(candidate),
		)

		if (file === undefined && SOURCE_FILE.test(base)) throw new Error(`${from}: ${specifier}`)

		return file
	}

	return FOLLOWED.test(specifier) ? createRequire(from).resolve(specifier) : undefined
}

/** Each file of `shared/src` and `ui/src` that a walk from the entries of the app reaches. */
function walkGraph(appDir: string): string[] {
	const seen = new Set<string>()

	const queue = appEntries(appDir)

	for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
		if (seen.has(file)) continue

		seen.add(file)

		for (const specifier of specifiers(readFileSync(file, 'utf8'))) {
			const target = resolveImport(file, specifier)

			if (target !== undefined && !seen.has(target)) queue.push(target)
		}
	}

	return [...seen].filter((file) => SOURCE_DIRS.some((dir) => file.startsWith(dir + sep))).sort()
}

/** The files that the text of `app/sources.css` names, as absolute paths. */
function listedFiles(appDir: string, text: string): string[] {
	const from = dirname(join(appDir, SOURCES_FILE))

	return [...text.matchAll(/^@source '([^']+)';$/gm)].map((match) => resolve(from, match[1] ?? ''))
}

const BREAKPOINTS = new Set(['sm', 'md', 'lg', 'xl', '2xl'])

/** The breakpoints that a default of `ui` names, through the size classes. */
const DEFAULT_BREAKPOINTS = ['sm', 'lg']

/** The breakpoints that the keys of the object literals in `file` name. */
function mapBreakpoints(file: string): string[] {
	const found: string[] = []

	const visit = (node: ts.Node) => {
		if (ts.isObjectLiteralElement(node) && node.name && !ts.isComputedPropertyName(node.name)) {
			if (BREAKPOINTS.has(node.name.text)) found.push(node.name.text)
		}

		ts.forEachChild(node, visit)
	}

	visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest))

	return found
}

type Slot = { variants: Record<string, Record<string, unknown>>; compound: { class: unknown }[] }

type Unit = { config: { responsive: string[]; slots: Record<string, Slot> } }

function isUnit(value: unknown): value is Unit {
	return typeof value === 'function' && 'config' in value
}

/** Each class of the responsive axes of a unit, and of the units that it holds, with no prefix. */
function responsiveClasses(unit: Unit): string[] {
	const { responsive, slots } = unit.config

	const classes = Object.values(slots).flatMap(({ variants, compound }) => [
		...responsive.flatMap((axis) => Object.values(variants[axis] ?? {})),
		...compound.filter((rule) => responsive.some((axis) => axis in rule)).map((rule) => rule.class),
	])

	return [
		...classes
			.flat(Number.POSITIVE_INFINITY)
			.flatMap((text) => (typeof text === 'string' ? text.split(' ') : [])),
		...Object.values(unit as object)
			.filter(isUnit)
			.flatMap(responsiveClasses),
	]
}

/** Each breakpoint class that the recipes of the app can make at run time. */
async function breakpointClasses(appDir: string, walked: string[]): Promise<string[]> {
	const [ui, shared] = [true, false].map((inUi) =>
		walked.filter((file) => file.includes(`${sep}ui${sep}src${sep}`) === inUi),
	) as [string[], string[]]

	const breakpoints = new Set([
		...DEFAULT_BREAKPOINTS,
		...[...appEntries(appDir), ...shared].flatMap(mapBreakpoints),
	])

	const recipes = await Promise.all(
		ui
			.filter((file) => file.includes(`${sep}recipes${sep}kata${sep}`))
			.map((file): Promise<object> => import(pathToFileURL(file).href)),
	)

	const names = new Set(recipes.flatMap(Object.values).filter(isUnit).flatMap(responsiveClasses))

	return [...breakpoints].flatMap((breakpoint) => [...names].map((name) => `${breakpoint}:${name}`))
}

/** The classes that the text of `app/sources.css` takes out. */
function excludedClasses(text: string): Set<string> {
	return new Set(
		[...text.matchAll(/^@source not inline\('\{([^}]+)\}:(.+)'\);$/gm)].flatMap(
			([, breakpoints = '', name]) =>
				breakpoints.split(',').map((breakpoint) => `${breakpoint}:${name}`),
		),
	)
}

/** Runs `test` on an app that holds one module, with the text `text`. */
async function withApp(text: string, test: (appDir: string) => Promise<void>): Promise<void> {
	const appDir = mkdtempSync(join(tmpdir(), 'css-sources-'))

	try {
		writeFileSync(join(appDir, 'page.ts'), text)

		await test(appDir)
	} finally {
		rmSync(appDir, { recursive: true })
	}
}

// The graph and the walk of each app run at collection, which has no budget
// (CONVENTIONS.md §10.14). esbuild and the walk read some thousand files.
const lists = await Promise.all(
	APPS.map(async (app) => {
		const appDir = join(APPS_DIR, app)

		const text = sourcesText(appDir, await graphSources(appDir))

		const walked = walkGraph(appDir)

		return {
			app,
			listed: listedFiles(appDir, text),
			walked,
			excluded: excludedClasses(text),
			made: await breakpointClasses(appDir, walked),
		}
	}),
)

describe('css sources of each app', () => {
	it.each(lists)(
		'$app lists each module of shared and ui that it imports',
		({ listed, walked }) => {
			expect(listed).toEqual(walked)
		},
	)

	it.each(lists)('$app keeps each breakpoint class that it can make', ({ excluded, made }) => {
		expect(made).toContain('sm:grid-cols-2')

		// No app names this breakpoint, so an empty list fails here.
		expect(excluded).toContain('2xl:grid-cols-2')

		expect(made.filter((name) => excluded.has(name))).toEqual([])
	})

	it.each([
		['no file holds, at no breakpoint', 'null', '{sm,md,lg,xl,2xl}'],
		['a file holds, at the breakpoints of the defaults', `'grid-cols-2'`, '{md,xl,2xl}'],
		['a map of the app names', `['grid-cols-2', { initial: 1, md: 2 }]`, '{xl,2xl}'],
		['a map names with a quoted key', `['grid-cols-2', { '2xl': 2 }]`, '{md,xl}'],
		['a file holds with its prefix', `'grid-cols-2 xl:grid-cols-2'`, '{md,2xl}'],
	])('keeps a breakpoint class that %s', async (_case, value, breakpoints) => {
		await withApp(`export const value = ${value}\n`, async (appDir) => {
			const { excluded } = await graphSources(appDir)

			expect(excluded.filter((pattern) => pattern.endsWith(':grid-cols-2'))).toEqual([
				`${breakpoints}:grid-cols-2`,
			])
		})
	})

	it.each([
		['a path in a variable', 'export const load = (name: string) => import(name)\n', 'import(name'],
		[
			'a template with a substitution',
			`export const load = (name: string) => import(\`ui/modules/\${name}\`)\n`,
			`import(\`ui/modules/\${name}\``,
		],
	])(
		'stops on a dynamic import with %s, which the graph cannot follow',
		async (_case, text, call) => {
			await withApp(text, async (appDir) => {
				await expect(graphSources(appDir)).rejects.toThrow(call)
			})
		},
	)
})
