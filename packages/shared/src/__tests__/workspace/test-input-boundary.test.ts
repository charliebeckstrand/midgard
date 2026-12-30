import { readFileSync } from 'node:fs'
import { join, matchesGlob } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

/** The tasks in the Turbo file of the root or of one package. */
function tasks(name?: string) {
	const root = name ? join(workspaceRoot, 'packages', name) : workspaceRoot
	const config: { tasks: Record<string, { inputs?: string[] }> } = JSON.parse(
		readFileSync(join(root, 'turbo.json'), 'utf8'),
	)

	return config.tasks
}

describe('the inputs of the test tasks', () => {
	// Both tasks run the hook file and fallback ledger checks. Each reads
	// files outside the package that Turbo cannot find from an import.
	it.each(['test', 'test:boundary'])(
		'ui#%s reads the browser floor and the Biome rules',
		(task) => {
			expect(tasks('ui')[task]?.inputs).toEqual(
				expect.arrayContaining([
					'$TURBO_ROOT$/.browserslistrc',
					'$TURBO_ROOT$/.biome/plugins/no-api-above-browser-floor.grit',
					'$TURBO_ROOT$/.biome/plugins/no-deep-main-file-import.grit',
				]),
			)
		},
	)

	it('the tests of the docs build read the shard that gives each page its job', () => {
		expect(tasks('ui')['test:docs-build']?.inputs).toContain('src/__tests__/setup/shard.ts')
	})

	// An app edit changes the CSS graph. Only the workspace project reads it.
	it.each(['package.json', 'tsconfig.json', 'src/page.tsx', 'src/worker.mjs'])(
		'shared#test:workspace tracks apps/example/%s',
		(file) => {
			const inputs = tasks('shared')['test:workspace']?.inputs ?? []
			expect(inputs.some((glob) => matchesGlob(`$TURBO_ROOT$/apps/example/${file}`, glob))).toBe(
				true,
			)
		},
	)

	it.each(['test', 'test:changed'])('shared#%s ignores the source of other apps', (task) => {
		const inputs = tasks('shared')[task]?.inputs ?? tasks()[task]?.inputs
		expect(
			inputs?.some((glob) => matchesGlob('$TURBO_ROOT$/apps/example/src/page.tsx', glob)),
		).toBe(false)
	})

	it('the root test command runs the unit tests and the workspace checks of shared', () => {
		const manifest: { scripts: { test: string } } = JSON.parse(
			readFileSync(join(workspaceRoot, 'package.json'), 'utf8'),
		)
		expect(manifest.scripts.test.split(/\s+/)).toEqual(
			expect.arrayContaining(['test', 'shared#test:workspace']),
		)
	})
})
