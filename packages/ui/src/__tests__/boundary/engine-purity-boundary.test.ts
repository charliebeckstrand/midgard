import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, walkSource } from '../../../scripts/source/walk'
import { runtimeFiles } from '../helpers/import-graph'
import { REACT_SPECIFIER, parseImports, resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// The engine of each module is a pure core. This gate holds the invariant once
// for each engine.
//
// A pure engine is a d3-style functional core: framework-free, callable and
// benchable outside React, and importable without dragging the module's React
// shell in behind it. Four rules carry that:
//
//   - no `'use client'`: the engine is not a client boundary
//   - no runtime `react` / `react-dom` / `motion` / `@dnd-kit` / `@floating-ui`
//     import (a type-only import is fine: `CSSProperties`, `ReactNode`, and
//     dnd-kit's `ClientRect` describe data the shell renders or hands back)
//   - no runtime import of a file of the module outside the engine, at the
//     module root or in another folder of it: the arrow runs shell → engine,
//     never back, so the engine stands alone
//   - no `index` barrel: the engine is imported file-by-file, so a consumer
//     pays for the leaf it names and nothing else
//
// `modules/chart/engine` is not on the list. It also holds the React shell of
// the charts, so only a part of it is pure. `CHART_PURE_CORES` names that part,
// and the gate applies the same rules to each engine file that the part reaches.
// A chart engine file that a pure engine imports at runtime also joins that
// part, because the pure engine is only as pure as what it reads.
//
// `plot` holds the parts that the chart and the map share, and it holds React
// parts too. `PLOT_PURE_CORES` names its pure part, and a file of `plot` that a
// pure engine imports at runtime joins it. The map engine reads the palette and
// the legend schema of `plot` in this way.
// The list is explicit and not a `modules/*/engine` glob, so a new pure engine
// opts in when it joins the list.
const PURE_ENGINES = [
	'chat',
	'dashboard',
	'form',
	'grid',
	'kanban',
	'map',
	'query',
	'wysiwyg',
] as const

const enginePath = (module: string) => join(srcDir, 'modules', module, 'engine')

// The pure cores of the chart engine, relative to `modules/chart/engine`. A
// folder stands for each source file in it.
const CHART_PURE_CORES = [
	'chart-geometry',
	'chart-cartesian',
	'chart-scale.ts',
	'chart-hit-test.ts',
	'chart-layout.ts',
	'chart-time.ts',
	'chart-legend/fit.ts',
] as const

// The pure cores of `plot`, relative to `plot`.
const PLOT_PURE_CORES = ['coords.ts', 'tier.ts', 'legend/band.ts', 'legend/range.ts'] as const

const plotPath = join(srcDir, 'plot')

/** Whether a runtime import of `specifier` costs an engine its independence. */
function isFrameworkSpecifier(specifier: string): boolean {
	return (
		REACT_SPECIFIER.test(specifier) ||
		/^(motion|framer-motion)\b/.test(specifier) ||
		/^@(dnd-kit|floating-ui)\//.test(specifier)
	)
}

/**
 * Every framework reach in one file: a client-boundary directive, each runtime
 * import of a framework package, and JSX. Empty for a pure file. The rule and
 * its self-check both read this, so neither can drift from the other.
 *
 * @remarks A `.tsx` file counts as JSX. The `react-jsx` transform adds a
 * runtime import of `react/jsx-runtime` at compile time, so the source text of
 * a component can show no import of React.
 */
function frameworkReaches(file: string, content: string): string[] {
	const found: string[] = []

	if (file.endsWith('.tsx')) found.push('JSX, which imports react/jsx-runtime at runtime')

	if (/^\s*['"]use client['"]/m.test(content)) found.push("'use client'")

	for (const { specifier, runtime } of parseImports(content)) {
		if (runtime && isFrameworkSpecifier(specifier)) found.push(`runtime import of '${specifier}'`)
	}

	return found
}

/** A source file of an engine: its absolute path, its path relative to `srcDir`, and its text. */
type EngineFile = { file: string; rel: string; content: string }

const toEngineFile = (file: string, content: string): EngineFile => ({
	file,
	rel: srcRelative(file),
	content,
})

/** Whether `file` is under `dir`. */
const isUnder = (dir: string, file: string) => !relative(dir, file).startsWith('..')

/** Every source file under an engine. */
function engineFiles(dir: string): EngineFile[] {
	const out: EngineFile[] = []

	walkSource(dir, (file, content) => {
		if (isSourceFile(file)) out.push(toEngineFile(file, content))
	})

	return out
}

/**
 * Each file under `dir` that a pure file of `readers` imports at runtime. The
 * pure file reads these files, so they join the pure cores.
 */
function pureReach(dir: string, readers: readonly EngineFile[]): Set<string> {
	const reached = new Set<string>()

	for (const { file, content } of readers) {
		for (const { specifier, runtime } of parseImports(content)) {
			if (!runtime || !specifier.startsWith('.')) continue

			const target = resolveSource(file, specifier)

			if (target !== undefined && isUnder(dir, target)) reached.add(target)
		}
	}

	return reached
}

/**
 * Each file of the pure `cores` of `dir`, each file of `dir` that a pure file of
 * `readers` imports at runtime, and each file of `dir` that a runtime import from them
 * reaches. A pure core that imports a shell file at runtime thus
 * brings that file under the rules, and the rules then fail on it. The walk
 * stays in `dir`, as the rules for the other engines do.
 */
function pureFiles(
	dir: string,
	pureCores: readonly string[],
	readers: readonly EngineFile[],
): EngineFile[] {
	const cores: string[] = [...pureReach(dir, readers)]

	for (const core of pureCores) {
		const path = join(dir, core)

		if (core.endsWith('.ts')) cores.push(path)
		else
			walkSource(path, (file) => {
				if (isSourceFile(file)) cores.push(file)
			})
	}

	return [...runtimeFiles(cores, (file) => !isUnder(dir, file))].map((file) =>
		toEngineFile(file, readFileSync(file, 'utf8')),
	)
}

/** One engine that the rules hold: its name, the root of its module, its folder, and its files. */
type Engine = { name: string; root: string; engine: string; files: EngineFile[] }

const moduleEngine = (module: string, files: EngineFile[]): Engine => ({
	name: `modules/${module}/engine`,
	root: join(srcDir, 'modules', module),
	engine: enginePath(module),
	files,
})

const pureEngines = PURE_ENGINES.map((module) =>
	moduleEngine(module, engineFiles(enginePath(module))),
)

const pureEngineFiles = pureEngines.flatMap(({ files }) => files)

const chartPure = pureFiles(enginePath('chart'), CHART_PURE_CORES, pureEngineFiles)

/**
 * The files that the rules hold for each engine. The pure part of the chart
 * reads `plot` too, so what it reads there joins the pure part of `plot`.
 * `plot` is its own root, so it has no shell.
 */
const ENGINES: Engine[] = [
	...pureEngines,
	moduleEngine('chart', chartPure),
	{
		name: 'plot',
		root: plotPath,
		engine: plotPath,
		files: pureFiles(plotPath, PLOT_PURE_CORES, [...pureEngineFiles, ...chartPure]),
	},
]

describe('engine purity boundary', () => {
	for (const { name, root, engine, files } of ENGINES) {
		it(`${name} has files to check`, () => {
			expect(files.length).toBeGreaterThan(0)
		})

		it(`${name} imports no framework at runtime and declares no client boundary`, () => {
			const violations = files.flatMap(({ rel, content }) =>
				frameworkReaches(rel, content).map((reach) => `${rel} → ${reach}`),
			)

			expect(
				violations,
				`\`${name}\` is a pure core. Drop the 'use client', or import the framework as a type only:\n  ${violations.join('\n  ')}`,
			).toEqual([])
		})

		it(`${name} never imports from its module root at runtime`, () => {
			// A file of the module outside its engine is a part of the shell, at
			// the root or in a folder of the module, such as `query/query-builder`.
			const isShell = (target: string | undefined) =>
				target !== undefined && isUnder(root, target) && !isUnder(engine, target)

			const violations = files.flatMap(({ file, rel, content }) =>
				parseImports(content)
					.filter(
						({ specifier, runtime }) =>
							runtime && specifier.startsWith('.') && isShell(resolveSource(file, specifier)),
					)
					.map(({ specifier }) => `${rel} → runtime import of '${specifier}'`),
			)

			expect(
				violations,
				`\`${name}\` must not depend on its React shell. Move the shared part into the engine, and let the shell import it:\n  ${violations.join('\n  ')}`,
			).toEqual([])
		})

		it(`${name} carries no index barrel`, () => {
			const found = files.filter(({ rel }) => /\/index\.tsx?$/.test(rel)).map(({ rel }) => rel)

			expect(
				found,
				`\`${name}\` is imported file-by-file, so it carries no barrel. Delete the index, and import each file by its path:\n  ${found.join('\n  ')}`,
			).toEqual([])
		})
	}
})

describe('engine purity boundary · self-check', () => {
	// The rules above only earn their place if they can fail. Each of these is a
	// violation that the gate must catch.
	const cases = [
		{ label: "'use client'", content: "'use client'\n\nexport const a = 1\n" },
		{ label: 'runtime react', content: "import { useMemo } from 'react'\n" },
		{ label: 'mixed type/value clause', content: "import { type A, b } from 'react'\n" },
		{ label: 'runtime motion', content: "import { motion } from 'motion/react'\n" },
		{ label: 'runtime @dnd-kit', content: "import { arrayMove } from '@dnd-kit/sortable'\n" },
		{
			label: 'runtime @floating-ui',
			content: "import { useFloating } from '@floating-ui/react'\n",
		},
	]

	for (const { label, content } of cases) {
		it(`detects ${label}`, () => {
			expect(frameworkReaches('core.ts', content)).not.toEqual([])
		})
	}

	it('detects JSX with no import of React', () => {
		expect(frameworkReaches('grid-lines.tsx', 'export const a = 1\n')).not.toEqual([])
	})

	it('allows a type-only framework import', () => {
		const refs = parseImports("import type { CSSProperties } from 'react'\n")

		expect(refs).toEqual([{ specifier: 'react', runtime: false }])
	})

	it('spares a type-only import of a banned package', () => {
		// `grid-reorder-compute.ts` describes its modifiers with dnd-kit's own
		// `ClientRect` / `Transform` / `Modifier`. The specifier is banned and the
		// clause erases, so only the rule's runtime half can spare it.
		const content = "import type { ClientRect, Modifier } from '@dnd-kit/core'\n"

		expect(isFrameworkSpecifier('@dnd-kit/core')).toBe(true)

		expect(frameworkReaches('core.ts', content)).toEqual([])
	})

	it('allows a clause whose every binding is type-qualified', () => {
		const refs = parseImports("import { type A, type B } from 'react'\n")

		expect(refs[0]?.runtime).toBe(false)
	})

	it('detects a runtime import of a subpath of react-dom', () => {
		expect(
			frameworkReaches('core.ts', "import { flushSync } from 'react-dom/client'\n"),
		).not.toEqual([])
	})

	it('reads a type import after a bare import as a type import', () => {
		const refs = parseImports("import './a'\nimport type { B } from './b'\n")

		expect(refs).toEqual([
			{ specifier: './b', runtime: false },
			{ specifier: './a', runtime: true },
		])
	})

	it('reads a type re-export after a bare import as a type re-export', () => {
		const refs = parseImports("import './a'\nexport type { T } from './b'\n")

		expect(refs).toEqual([
			{ specifier: './b', runtime: false },
			{ specifier: './a', runtime: true },
		])
	})

	it('reads a clause whose comment holds a quote', () => {
		const refs = parseImports("import {\n\tuseMemo, // don't drop\n} from 'react'\n")

		expect(refs).toEqual([{ specifier: 'react', runtime: true }])
	})

	it('does not let one import statement swallow the next', () => {
		const refs = parseImports(
			"import {\n\tuseMemo,\n} from 'react'\nimport { cn } from '../../core'\n",
		)

		expect(refs.map((ref) => ref.specifier)).toEqual(['react', '../../core'])
	})
})
