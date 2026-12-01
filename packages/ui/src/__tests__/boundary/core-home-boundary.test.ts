import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { srcDir, uiRoot } from '../helpers/walk-source'

// The `core` folder holds three kinds of code (CONVENTIONS.md §9.3):
//
//   1. A file at the top of `core/` that `core/index.ts` exports from. That
//      barrel is the package export `ui/core`.
//   2. A folder that holds a Tailwind plugin, which `styles/tailwind.css`
//      loads with `@plugin`.
//   3. The recipe engine, `core/recipe/`.
//
// Each other shared helper goes in `utilities/`. Without this rule, an
// internal helper went to `core` or to `utilities` by chance.

const coreDir = join(srcDir, 'core')

const barrel = readFileSync(join(coreDir, 'index.ts'), 'utf8')

/** The specifiers of the `export … from` statements of the `core` barrel. */
const barrelSources = [...barrel.matchAll(/^export\s[^;]*?from\s+'([^']+)'/gms)].map(
	(m) => m[1] ?? '',
)

/** The `core` folders that `styles/tailwind.css` loads a plugin from. */
const pluginFolders = new Set(
	[
		...readFileSync(join(uiRoot, 'styles', 'tailwind.css'), 'utf8').matchAll(
			/@plugin\s+'\.\.\/src\/core\/([^/']+)\//g,
		),
	].map((m) => m[1]),
)

const entries = readdirSync(coreDir, { withFileTypes: true })

describe('core home boundary', () => {
	it('re-exports only files of core from the core barrel', () => {
		expect(barrelSources.length).toBeGreaterThan(0)

		expect(
			barrelSources.filter((source) => !source.startsWith('./')),
			'the core barrel re-exports only files of core (CONVENTIONS §9.3). Import the name from its home, and drop the re-export',
		).toEqual([])
	})

	it('holds each top file of core in the core barrel', () => {
		const exported = new Set(
			barrelSources.map((source) => source.replace(/^\.\//, '').split('/')[0]),
		)

		const stray = entries
			.filter((entry) => entry.isFile() && entry.name !== 'index.ts')
			.map((entry) => entry.name.replace(/\.tsx?$/, ''))
			.filter((name) => !exported.has(name))

		expect(stray, 'move each file that ui/core does not export to utilities/').toEqual([])
	})

	it('holds only Tailwind plugins and the recipe engine in the folders of core', () => {
		expect(pluginFolders.size).toBeGreaterThan(0)

		const stray = entries
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.filter((name) => name !== 'recipe' && !pluginFolders.has(name))

		expect(
			stray,
			'a folder of core holds a Tailwind plugin that styles/tailwind.css loads, or the recipe engine (CONVENTIONS §9.3). Move each other folder to utilities/',
		).toEqual([])
	})
})
