import { readFileSync } from 'node:fs'
import { relative, sep } from 'node:path'
import type { Break } from '../../../scripts/source/prose.ts'
import { fileBreaks, mayContainAside, stringBreaks } from '../../../scripts/source/prose.ts'
import type { TypeScriptServer } from '../../../scripts/source/ts-server.ts'
import { packageFiles, walkSource } from '../../../scripts/source/walk.ts'
import { srcDir, srcRelative, uiRoot } from './walk-source.ts'

const SOURCE_FILE = /\.tsx?$/

/**
 * Every rule break in the shipped tree, in file order. The tree includes the
 * docs site and its demo pages. `walkSource` removes the test and benchmark
 * trees.
 *
 * @param server - The TypeScript server that parses the tree, in one project.
 */
export function scanPackage(server: TypeScriptServer): Break[] {
	const files: string[] = []

	walkSource(srcDir, (file) => {
		if (SOURCE_FILE.test(file)) files.push(file)
	})

	const breaks = [...server.parse(files)].flatMap(([file, source]) =>
		fileBreaks(srcRelative(file), source),
	)

	return breaks.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
}

/**
 * The living Markdown the scan covers: the curated surface docs, the hub, and
 * the READMEs that hold detail from the hub (CONVENTIONS.md §12.2). Paths are
 * relative to the package root.
 */
export const LIVING_MARKDOWN = [
	'REFERENCE.md',
	'scripts/README.md',
	'src/core/density/README.md',
	'docs/README.md',
	'docs/COMPONENTS.md',
	'docs/CORE.md',
	'docs/HOOKS.md',
	'docs/LAYOUTS.md',
	'docs/MODULES.md',
	'docs/PRIMITIVES.md',
	'docs/PROVIDERS.md',
	'docs/RECIPES.md',
	'docs/STRUCTURE.md',
	'docs/UTILITIES.md',
]

/**
 * Every Markdown file in the package: the living Markdown, the design
 * records, the benchmark notes, and the plans. The scan
 * reads the list from the tree, so a new file comes into the scan with no edit
 * here. Paths are relative to the package root.
 */
export const PACKAGE_MARKDOWN = packageFiles(uiRoot, (file) => file.endsWith('.md'))
	.map((file) => relative(uiRoot, file).split(sep).join('/'))
	.sort()

const UNSHIPPED_TREE = /[\\/](?:__tests__|__benchmarks__)[\\/]/

/**
 * Every cadence rule 5 break in the comments and the prose strings that
 * {@link scanPackage} does not read: the test and benchmark trees, the scripts,
 * and the configs at the package root. A reader of those comments is a reader
 * too, and so is a reader of a title or a failure message, so the aside rule
 * holds there. The other rules are not gated there.
 *
 * @param server - The TypeScript server that parses the files, in one project.
 */
export function scanUnshipped(server: TypeScriptServer): Break[] {
	const files = packageFiles(
		uiRoot,
		(file) =>
			SOURCE_FILE.test(file) && (!file.startsWith(srcDir + sep) || UNSHIPPED_TREE.test(file)),
	)

	// Only the aside rule applies here. A file without a literal or escaped
	// em-dash cannot break it. The AST readers still distinguish prose from data.
	const candidates = files.filter((file) => mayContainAside(readFileSync(file, 'utf8')))
	const breaks = (candidates.length === 0 ? [] : [...server.parse(candidates)]).flatMap(
		([file, source]) => {
			const key = relative(uiRoot, file).split(sep).join('/')

			return [
				...fileBreaks(key, source).filter((item) => item.rule === 'aside'),
				...stringBreaks(key, source),
			]
		},
	)

	return breaks.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
}
