import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { walkSource } from '../../../scripts/source/walk'
import { runtimeFiles } from '../helpers/import-graph'
import { parseImports, resolveSource } from '../helpers/source-imports'
import { docblockEnvironment, docsTestDir, srcDir, srcRelative } from '../helpers/walk-source'

// A preload is a module that a test file imports so that lazy modules load before
// its cases. It is a setup module whose top-level await loads them, or it is the
// lazy module itself. Some test files import a preload themselves, and do not
// get it from the setup of their project (`vitest.config.ts`). Each test file of
// such a project whose static imports reach a loader of the preload imports the
// preload, and no other file does. The walk is the walk of Vitest for these
// files: for an edit of each loader, `vitest list --changed` selects the same
// files.
//
// - In `unit`, each file that reaches a grid loader imports
//   `setup/grid-modules.ts`. Vitest runs each file of a project when the import
//   graph of a setup file reaches a changed file, so the load in the setup made
//   `test:changed` run each file of `unit` for an edit of about half of the
//   source.
// - In `integration`, each file that reaches a loader of the lazy modules
//   imports `setup/lazy-modules.ts`. A file of this project mocks modules of
//   its own, and a setup file runs before the mocks of the file, so a load in a
//   setup file binds the real module. A test file runs its `vi.mock` calls
//   before its imports, so the import binds the doubles. The load is not in a
//   hook, because a hook has the hook limit, and the cold load of the query
//   builder passed it.
// - In `docs`, each file that reaches the provider of the docs search imports
//   the palette (`search-palette.tsx`). The provider loads the palette 1 s after
//   its mount, so a case that lives longer than 1 s starts the load. The palette
//   imports the entries of the search, and the docs plugin reads the API of each
//   component to make them. On a machine with other work, such as the pre-push
//   gate, that took more than the hook limit. The wait for the load at the end of
//   the case (`setup/index.ts`) then failed, and each later case found an empty
//   page.

const testsDir = join(srcDir, '__tests__')

const setupDir = join(testsDir, 'setup')

const searchDir = join(srcDir, 'docs', 'search', 'ui')

/** The folders of `src/__tests__` that `unit` does not run (`vitest.config.ts`). */
const OTHER_PROJECTS = new Set(['browser', 'compiler', 'docs-build', 'boundary', 'geometry'])

/** The test files of `unit`: each jsdom test file of `src/__tests__` apart from the other projects. */
function unitFiles(): Map<string, string> {
	const files = new Map<string, string>()

	walkSource(
		testsDir,
		(file, content) => {
			if (/\.test\.tsx?$/.test(file) && docblockEnvironment(content) !== 'node') {
				files.set(file, content)
			}
		},
		OTHER_PROJECTS,
	)

	return files
}

/** The test files of `integration`: each test file of `boundary/` that is not a boundary scan. */
function integrationFiles(): Map<string, string> {
	const boundaryDir = join(testsDir, 'boundary')

	const files = new Map<string, string>()

	for (const name of readdirSync(boundaryDir)) {
		if (/\.test\.tsx?$/.test(name) && !name.endsWith('-boundary.test.ts')) {
			const file = join(boundaryDir, name)

			files.set(file, readFileSync(file, 'utf8'))
		}
	}

	return files
}

/** The test files of `docs`: each jsdom test file of the docs app. */
function docsFiles(): Map<string, string> {
	const files = new Map<string, string>()

	walkSource(docsTestDir, (file, content) => {
		if (/\.test\.tsx?$/.test(file) && docblockEnvironment(content) !== 'node') {
			files.set(file, content)
		}
	})

	return files
}

/** A preload, the modules that hold its lazy loads, and the test files that must import it. */
type Preload = {
	project: string
	preload: string
	loaders: ReadonlySet<string>
	files: Map<string, string>
}

// The scan reads each file at collection, so the cases read the result.
const preloads: Preload[] = [
	{
		project: 'unit',
		preload: join(setupDir, 'grid-modules.ts'),
		loaders: new Set(
			['grid-data.tsx', 'grid-data-dialogs.tsx', 'grid-region.tsx'].map((file) =>
				join(srcDir, 'modules', 'grid', file),
			),
		),
		files: unitFiles(),
	},
	{
		project: 'integration',
		preload: join(setupDir, 'lazy-modules.ts'),
		loaders: new Set([
			join(srcDir, 'components', 'tooltip', 'tooltip-body-loader.ts'),
			join(srcDir, 'components', 'list', 'use-list-dnd.ts'),
			join(srcDir, 'modules', 'query', 'query-builder', 'use-query-builder-dnd.ts'),
		]),
		files: integrationFiles(),
	},
	{
		project: 'docs',
		preload: join(searchDir, 'search-palette.tsx'),
		loaders: new Set([join(searchDir, 'search-provider.tsx')]),
		files: docsFiles(),
	},
]

/** Whether the static imports of `file` reach a loader of `preload`, apart from the preload. */
function reachesLoader({ preload, loaders }: Preload, file: string): boolean {
	const reached = runtimeFiles([file], (next) => next === preload)

	return [...reached].some((next) => loaders.has(next))
}

/** Whether `content` of `file` imports `preload`. */
function importsPreload(preload: string, file: string, content: string): boolean {
	return parseImports(content).some(
		({ specifier }) => specifier.startsWith('.') && resolveSource(file, specifier) === preload,
	)
}

function findings(entry: Preload): string[] {
	const name = srcRelative(entry.preload)
		.replace(/^__tests__\//, '')
		.replace(/\.ts$/, '')

	return [...entry.files].flatMap(([file, content]) => {
		const reaches = reachesLoader(entry, file)

		const imports = importsPreload(entry.preload, file, content)

		if (reaches && !imports) return [`${srcRelative(file)}: import '…/${name}'`]

		if (!reaches && imports) return [`${srcRelative(file)}: remove the import of ${name}`]

		return []
	})
}

describe('preload boundary', () => {
	it.each(preloads.map((entry) => [entry.project, entry] as const))(
		'gives the preload of %s to exactly the files that reach one of its loaders',
		(_, entry) => {
			expect(findings(entry)).toEqual([])
		},
	)

	it('reads the files of each project, and finds files that reach a loader', () => {
		const [grid, lazy, search] = preloads as [Preload, Preload, Preload]

		// The control: the grid suite reaches each grid loader through the barrel.
		expect(grid.files.size).toBeGreaterThan(400)

		expect(reachesLoader(grid, join(testsDir, 'modules', 'grid.test.tsx'))).toBe(true)

		expect(reachesLoader(grid, join(testsDir, 'hooks', 'use-controllable.test.ts'))).toBe(false)

		// The query builder suite reaches its drag loader, and a time zone suite
		// reaches no lazy loader.
		expect(lazy.files.size).toBeGreaterThan(40)

		expect(reachesLoader(lazy, join(testsDir, 'boundary', 'query-builder-render.test.tsx'))).toBe(
			true,
		)

		expect(reachesLoader(lazy, join(testsDir, 'boundary', 'chart-time-zone.test.ts'))).toBe(false)

		// The shell of the docs reaches the provider of the search, and a page alone
		// does not.
		expect(search.files.size).toBeGreaterThan(30)

		expect(reachesLoader(search, join(docsTestDir, 'root-locale.test.tsx'))).toBe(true)

		expect(reachesLoader(search, join(docsTestDir, 'page.test.tsx'))).toBe(false)
	})
})
