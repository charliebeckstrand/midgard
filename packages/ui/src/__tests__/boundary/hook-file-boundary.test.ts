import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportedHooks, hookStem } from '../../../scripts/source/hook-files'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative, workspaceRoot } from '../helpers/walk-source'

// Each unit keeps its hooks in leaf files (CONVENTIONS.md §3.3 to §3.5). A
// unit is a component, a module, a structure unit, a provider, a layout, or a
// primitive. Its main file and its part files hold components. A hook that it
// exports is in a `use-*` file. A context and the hooks that read it are in
// `context.ts`. Thus a sibling can import a hook without the components next
// to it. The flat `hooks/` tree holds one `use-*` file for each stem. The
// docs app keeps the same rules, so the gate reads `docs/` too. There, the
// folder of a file is its unit.
//
//   1. A file that exports a hook is a `use-*` file or a `context` file.
//   2. Each hook that a `use-*` file exports has the stem of the file in its
//      name. In a component, a module, a structure unit, a provider, or a
//      layout, the stem leaves out the unit that the folder names, so
//      `use-grid-active-cell.ts` in `modules/grid` can export `useActiveCell`.
//      A primitive is a namespace that other units read, so the stem of a
//      primitive hook keeps the name of the primitive, as in the flat `hooks/`
//      tree: `use-focus-return.ts` exports `useFocusReturn`, and
//      `use-initial-focus.ts` exports `useInitialFocus`. Words can come
//      before or after the stem: `use-query-value.ts` can export
//      `useQueryValue` and `useDeferredQueryValue`.
//
// The `no-deep-main-file-import` Biome plugin holds a third rule: no file of a
// unit imports the main `<name>` file of another unit that has a barrel. A
// pattern cannot read the disk, so the plugin names each primitive that has a
// barrel, and takes each unit of the other trees to have one. The last case
// here holds both against the disk.

const TREES = [
	'components',
	'docs',
	'hooks',
	'layouts',
	'modules',
	'plot',
	'primitives',
	'providers',
	'structure',
]

const HOOK_FILE = /^(?:use-[a-z0-9-]+|context)\.tsx?$/

const MAIN_FILE_PLUGIN = join(workspaceRoot, '.biome', 'plugins', 'no-deep-main-file-import.grit')

// The trees in which the plugin takes each unit to have a barrel.
const BARRELED_TREES = ['components', 'layouts', 'modules', 'providers', 'structure']

// The branch of the plugin that names the primitives with a barrel.
const PRIMITIVE_BRANCH = /\(primitives\)\/\(([a-z|-]+)\)/

/**
 * The unit that the stem of a hook file leaves out, or `null` when the stem
 * keeps each word: in the flat `hooks/` tree, in a primitive, and in a module
 * engine concept folder, whose files take short names. A file directly under
 * a module `engine/` leaves out the name of the module.
 */
function findUnit(file: string): string | null {
	const parts = relative(srcDir, dirname(file)).split(sep)

	const [tree, name, sub] = parts

	if (tree === 'hooks' && parts.length === 1) return null

	if (tree === 'primitives') return null

	if (tree === 'modules' && sub === 'engine') return parts.length === 3 ? (name ?? null) : null

	return parts.at(-1) ?? null
}

function unitsWithBarrel(tree: string): Set<string> {
	const names = new Set<string>()

	for (const entry of readdirSync(join(srcDir, tree), { withFileTypes: true })) {
		if (!entry.isDirectory()) continue

		try {
			statSync(join(srcDir, tree, entry.name, 'index.ts'))

			names.add(entry.name)
		} catch {}
	}

	return names
}

function eachSource(visit: (file: string, content: string) => void): void {
	for (const tree of TREES) {
		walkSource(join(srcDir, tree), (file, content) => {
			if (isSourceFile(file)) visit(file, content)
		})
	}
}

describe('hook file boundary', () => {
	it('a unit exports each hook from a use-* file or a context file', () => {
		const violations: string[] = []

		eachSource((file, content) => {
			const name = basename(file)

			if (name === 'index.ts' || HOOK_FILE.test(name)) return

			if (exportedHooks(stripSourceComments(content)).length > 0) violations.push(srcRelative(file))
		})

		expect(
			violations,
			`hook exported from a file that is not use-* or context (CONVENTIONS.md §3.5):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('a use-* file names each hook that it exports after the file', () => {
		const violations: string[] = []

		eachSource((file, content) => {
			if (!basename(file).startsWith('use-')) return

			const stem = hookStem(file, findUnit(file))

			for (const hook of exportedHooks(stripSourceComments(content))) {
				if (!hook.slice(3).toLowerCase().includes(stem))
					violations.push(`${srcRelative(file)}: ${hook}`)
			}
		})

		expect(
			violations,
			`hook without the stem of its file in its name (rename the hook or the file):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('the main-file plugin matches the barrels on disk', () => {
		const unbarreled = BARRELED_TREES.flatMap((tree) =>
			readdirSync(join(srcDir, tree), { withFileTypes: true })
				.filter((entry) => entry.isDirectory() && !unitsWithBarrel(tree).has(entry.name))
				.map((entry) => `${tree}/${entry.name}`),
		)

		expect(
			unbarreled,
			`the plugin takes each unit of these trees to have a barrel. Give the unit an index.ts:\n  ${unbarreled.join('\n  ')}`,
		).toEqual([])

		const named =
			PRIMITIVE_BRANCH.exec(readFileSync(MAIN_FILE_PLUGIN, 'utf8'))?.[1]?.split('|') ?? []

		expect(
			named.sort(),
			'set the primitive branch of `.biome/plugins/no-deep-main-file-import.grit` to the primitives with an index.ts',
		).toEqual([...unitsWithBarrel('primitives')].sort())
	})
})
