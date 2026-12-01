import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, walkSource } from '../../../scripts/source/walk'
import { runtimeFiles } from '../helpers/import-graph'
import { parseImports, REACT_SPECIFIER, resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// The ROADMAP of each module with an engine states the pure-core invariant in
// prose. This gate holds it once for each engine, so the rule does not depend on
// a grep that runs only when a person reads a ROADMAP.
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
// part, because the pure engine is only as pure as what it reads. The map
// engine reads the chart palette and the legend schema in this way.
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

// The pure cores of the chart engine, relative to `modules/chart/engine`: the
// chart ROADMAP §Engine names them. A folder stands for each source file in it.
const CHART_PURE_CORES = [
	'chart-geometry',
	'chart-cartesian',
	'chart-scale.ts',
	'chart-coords.ts',
	'chart-hit-test.ts',
	'chart-layout.ts',
	'chart-time.ts',
	'chart-legend/fit.ts',
	'chart-legend/band.ts',
	'chart-legend/range.ts',
] as const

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
 * Each file under `dir` that a file of a pure engine imports at runtime. The
 * pure engine reads these files, so they join the pure cores.
 */
function pureEngineReach(dir: string): Set<string> {
	const reached = new Set<string>()

	for (const module of PURE_ENGINES) {
		for (const { file, content } of engineFiles(enginePath(module))) {
			for (const { specifier, runtime } of parseImports(content)) {
				if (!runtime || !specifier.startsWith('.')) continue

				const target = resolveSource(file, specifier)

				if (target !== undefined && isUnder(dir, target)) reached.add(target)
			}
		}
	}

	return reached
}

/**
 * Each file of the chart pure cores, each chart engine file that a pure engine
 * imports at runtime, and each engine file that a runtime import from them
 * reaches. A pure core that imports a shell file at runtime thus
 * brings that file under the rules, and the rules then fail on it. The walk
 * stays in the engine, as the rules for the other engines do.
 */
function chartPureFiles(): EngineFile[] {
	const dir = enginePath('chart')

	const cores: string[] = [...pureEngineReach(dir)]

	for (const core of CHART_PURE_CORES) {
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

/** The files that the rules hold for each engine. */
const ENGINES: { module: string; files: EngineFile[] }[] = [
	...PURE_ENGINES.map((module) => ({ module, files: engineFiles(enginePath(module)) })),
	{ module: 'chart', files: chartPureFiles() },
]

describe('engine purity boundary', () => {
	for (const { module, files } of ENGINES) {
		it(`${module}/engine has files to check`, () => {
			expect(files.length).toBeGreaterThan(0)
		})

		it(`${module}/engine imports no framework at runtime and declares no client boundary`, () => {
			const violations = files.flatMap(({ rel, content }) =>
				frameworkReaches(rel, content).map((reach) => `${rel} → ${reach}`),
			)

			expect(
				violations,
				`\`modules/${module}/engine\` is a pure core (see the module ROADMAP §Engine). Drop the 'use client', or import the framework as a type only:\n  ${violations.join('\n  ')}`,
			).toEqual([])
		})

		it(`${module}/engine never imports from its module root at runtime`, () => {
			const root = join(srcDir, 'modules', module)

			const engine = enginePath(module)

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
				`\`modules/${module}/engine\` must not depend on its React shell. Move the shared part into the engine, and let the shell import it:\n  ${violations.join('\n  ')}`,
			).toEqual([])
		})

		it(`${module}/engine carries no index barrel`, () => {
			const found = files.filter(({ rel }) => /\/index\.tsx?$/.test(rel)).map(({ rel }) => rel)

			expect(
				found,
				`\`modules/${module}/engine\` is imported file-by-file, so it carries no barrel. Delete the index, and import each file by its path:\n  ${found.join('\n  ')}`,
			).toEqual([])
		})
	}
})

// The map reads the chart engine: its pure engine reads the chart palette and
// the legend schema, and its shell reads the chart readout and press. The arrow
// runs one way only. The chart engine never imports the map, so a chart pulls
// in no map code, and the two modules form no cycle. A chart that draws a map,
// such as `ChoroplethChart`, sits outside the engine, in the shell of the chart
// module.
describe('chart and map boundary', () => {
	it('chart/engine never imports from the map module', () => {
		const map = join(srcDir, 'modules', 'map')

		const violations = engineFiles(enginePath('chart')).flatMap(({ file, rel, content }) =>
			parseImports(content)
				.filter(({ specifier }) => {
					if (!specifier.startsWith('.')) return false

					const target = resolveSource(file, specifier)

					return target !== undefined && isUnder(map, target)
				})
				.map(({ specifier }) => `${rel} → import of '${specifier}'`),
		)

		expect(
			violations,
			`The map reads \`modules/chart/engine\`, never the reverse. Move the shared part into the chart engine, or move the chart into the shell of the chart module:\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})

describe('engine purity boundary · self-check', () => {
	// The rules above only earn their place if they can fail. Each of these is a
	// violation the greps in the ROADMAPs were meant to catch.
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
