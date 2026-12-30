/**
 * Writes `app/sources.css` of the app in the current directory. The file names
 * the sources of `shared` and `ui` that Tailwind scans for the CSS of the app.
 *
 * `next build` gets each file of `shared/src` and `ui/src` that the app imports,
 * and no other file. An app uses a part of `ui`, and the classes of the other
 * modules, such as Wysiwyg or Kanban, are then not in the CSS of each route.
 * `next dev` gets all of `shared/src` and `ui/src` (`--full`), so a new import
 * shows its classes with no new run. The `build` and the `dev` scripts of each
 * app run this script first. The file is not in git.
 *
 * The import graph comes from esbuild. The entries are each module of the app,
 * other than its tests and its configs. The graph follows each import of
 * `shared` and `ui`, the dynamic imports included, and each source module that
 * a `new URL(…, import.meta.url)` names, such as a worker. Each other package is
 * external, because its classes are not in the CSS of the app. A dynamic import
 * that the graph cannot follow stops the run, because its classes would be lost
 * in production only. `src/__tests__/workspace/css-sources.test.ts` compares the list with
 * the graph.
 *
 * `ui/tailwind.css` builds the breakpoint classes of each responsive prop at
 * each breakpoint, because a recipe makes them at run time. For `next build`,
 * the file takes out each one that the app cannot make, with
 * `@source not inline(...)`. A class stays when both of these are true:
 *
 * - The class with no prefix is in a file that the app reaches.
 * - A default of `ui` names the breakpoint, or a module of the app or of
 *   `shared` has a key with the name of the breakpoint. A responsive prop thus
 *   takes a map that names its breakpoints as keys, such as `{ initial: 1, md: 2 }`.
 *
 * A class that a file holds with its prefix also stays.
 */

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'esbuild'
import { build } from 'esbuild'
import {
	DEFAULT_BREAKPOINTS,
	MIN_BREAKPOINTS,
	inlineBreakpointClasses,
} from 'ui/scripts/source/breakpoint-classes'

const PACKAGES_DIR = fileURLToPath(new URL('../../..', import.meta.url))

/**
 * The packages that the CSS of an app takes classes from, other than the app:
 * the folders of the source of each that never ship with an app.
 */
const PACKAGES: Record<string, readonly string[]> = {
	shared: ['__tests__'],
	ui: ['__tests__', '__benchmarks__', 'docs'],
}

const srcDir = (name: string): string => join(PACKAGES_DIR, name, 'src')

/** The source tree of each package that the CSS of an app takes classes from. */
export const SOURCE_DIRS = Object.keys(PACKAGES).map(srcDir)

/** A specifier of a package that the graph follows. */
const FOLLOWED = new RegExp(`^(?:${Object.keys(PACKAGES).join('|')})(?:/|$)`)

/** The file that this script writes, from the folder of the app. */
export const SOURCES_FILE = join('app', 'sources.css')

/**
 * What `app/sources.css` names: the paths that Tailwind scans, the paths that
 * the scan skips, the patterns of the classes that Tailwind does not build, and
 * a note for the header of the file.
 */
export type Sources = { note: string; scanned: string[]; skipped: string[]; excluded: string[] }

/** All of each source tree, for `next dev`, so a new import needs no new run. */
const FULL: Sources = {
	note: 'all of `shared/src` and `ui/src`',
	scanned: SOURCE_DIRS,
	skipped: Object.entries(PACKAGES).flatMap(([name, dirs]) =>
		dirs.map((dir) => join(srcDir(name), dir)),
	),
	excluded: [],
}

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/

const SKIPPED_FILE = /\.(?:test|spec|d)\.[cm]?tsx?$|\.config\.[cm]?ts$/

const SKIPPED_DIR = new Set(['__tests__', 'node_modules', '.next'])

/**
 * A dynamic import in the output whose path is not a literal, so esbuild did not
 * follow it: a variable, or a template with a substitution. esbuild follows a
 * relative template as a glob, and it writes a literal in place of a template
 * with no substitution.
 */
const UNFOLLOWED_IMPORT = /\b(?:import|require)\(\s*(?:(?!['"`])|`[^`]*\$\{)[^)]{0,80}/g

/** A `new URL('…', import.meta.url)` with a relative literal path. */
const URL_REFERENCE = /new URL\(\s*(['"`])(\.{1,2}\/[^'"`]+)\1\s*,\s*import\.meta\.url\s*\)/g

function walk(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name)

		if (entry.isDirectory()) return SKIPPED_DIR.has(entry.name) ? [] : walk(path)

		return SOURCE_FILE.test(entry.name) && !SKIPPED_FILE.test(entry.name) ? [path] : []
	})
}

/** Each module of the app that Next compiles: each module but its tests and its configs. */
export function appEntries(appDir: string): string[] {
	return walk(appDir).sort()
}

const externalPackages: Plugin = {
	name: 'external-packages',
	setup(pluginBuild) {
		pluginBuild.onResolve({ filter: /^[^./]/ }, ({ path }) =>
			FOLLOWED.test(path) ? undefined : { path, external: true },
		)
	},
}

/** A key of an object with the name of a breakpoint. A class prefix has no space after its colon. */
const BREAKPOINT_KEY = new RegExp(`(?<![\\w-])(${MIN_BREAKPOINTS.join('|')})['"]?:\\s`, 'g')

/**
 * The breakpoint classes of `ui/tailwind.css` that the app cannot make, as
 * patterns such as `{md,xl}:flex-row`. `files` are the files that the app
 * reaches.
 */
function unusedBreakpointClasses(files: readonly string[]): string[] {
	const texts = files.map((file) => ({ file, text: readFileSync(file, 'utf8') }))

	const breakpoints = new Set<string>(DEFAULT_BREAKPOINTS)

	for (const { file, text } of texts) {
		if (file.startsWith(srcDir('ui') + sep)) continue

		for (const [, breakpoint = ''] of text.matchAll(BREAKPOINT_KEY)) breakpoints.add(breakpoint)
	}

	const source = texts.map(({ text }) => text).join('\n')

	return inlineBreakpointClasses().flatMap((name) => {
		const reached = source.includes(name)

		const unused = MIN_BREAKPOINTS.filter(
			(breakpoint) =>
				!(reached && (breakpoints.has(breakpoint) || source.includes(`${breakpoint}:${name}`))),
		)

		return unused.length === 0 ? [] : [`{${unused.join(',')}}:${name}`]
	})
}

/** The source modules that each `new URL(…, import.meta.url)` of a module names. */
function urlReferences(file: string, text: string): string[] {
	return [...text.matchAll(URL_REFERENCE)]
		.map((match) => resolve(dirname(file), match[2] ?? ''))
		.filter((target) => SOURCE_FILE.test(target) && existsSync(target))
}

/**
 * The sources of the app at `appDir` for `next build`: each file of
 * `shared/src` and `ui/src` that the app reaches, as an absolute path, in order,
 * and the breakpoint classes that the app cannot make.
 *
 * @throws When esbuild cannot follow an import, such as a dynamic import with no
 * literal path.
 */
export async function graphSources(appDir: string): Promise<Sources> {
	const entries = new Set(appEntries(appDir))

	const reached = new Set<string>()

	for (let size = 0; entries.size !== size; ) {
		size = entries.size

		const result = await build({
			absWorkingDir: appDir,
			bundle: true,
			entryPoints: [...entries],
			format: 'esm',
			jsx: 'automatic',
			loader: { '.css': 'empty', '.json': 'empty' },
			logLevel: 'silent',
			metafile: true,
			outdir: 'out',
			platform: 'neutral',
			plugins: [externalPackages],
			splitting: true,
			write: false,
		})

		const unfollowed = result.outputFiles.flatMap((output) =>
			[...output.text.matchAll(UNFOLLOWED_IMPORT)].map((match) => match[0]),
		)

		if (unfollowed.length > 0) {
			throw new Error(
				`The import graph is not complete. esbuild cannot follow:\n${unfollowed.join('\n')}`,
			)
		}

		for (const input of Object.keys(result.metafile.inputs)) {
			const file = resolve(appDir, input)

			reached.add(file)

			for (const target of urlReferences(file, readFileSync(file, 'utf8'))) entries.add(target)
		}
	}

	const scanned = [...reached].filter((file) =>
		SOURCE_DIRS.some((dir) => file.startsWith(dir + sep)),
	)

	return {
		note: 'the files that the app imports, without the breakpoint classes that it cannot make',
		scanned: scanned.sort(),
		skipped: [],
		excluded: unusedBreakpointClasses([...reached]),
	}
}

/** The text of `app/sources.css` of the app at `appDir`. */
export function sourcesText(appDir: string, { note, scanned, skipped, excluded }: Sources): string {
	const from = dirname(join(appDir, SOURCES_FILE))

	const line = (path: string, not = ''): string =>
		`@source ${not}'${relative(from, path).split(sep).join('/')}';`

	const lines = [
		...scanned.map((path) => line(path)),
		...skipped.map((path) => line(path, 'not ')),
		...excluded.map((pattern) => `@source not inline('${pattern}');`),
	]

	return `/* Written by \`shared/scripts/sources/css.ts\`: ${note}. Not in git. */\n${lines.join('\n')}\n`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const appDir = process.cwd()

	const sources = process.argv.includes('--full') ? FULL : await graphSources(appDir)

	writeFileSync(join(appDir, SOURCES_FILE), sourcesText(appDir, sources))
}
