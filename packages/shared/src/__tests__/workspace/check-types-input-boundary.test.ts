import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The `vitest.config.ts` of each package reaches `vitest.shared.mts` of the
// root, so `tsc` checks that file in each project. Turbo replays an old pass of
// `check-types` when no input changed. Without the file in the inputs, a type
// error in it passes the gate. A package that sets its own `inputs` replaces
// the list of the root, so each list must have the file.

/** The input that each list of `check-types` must have. */
const SHARED_CONFIG = '$TURBO_ROOT$/vitest.shared.mts'

/** Each Turbo file of the workspace. Paths are relative to {@link workspaceRoot}. */
const TURBO_FILES: readonly string[] = [
	'turbo.json',
	...globSync('{apps,packages}/*/turbo.json', { cwd: workspaceRoot }).sort(),
]

/** The `inputs` that `file` gives to `check-types`, or `undefined` when it gives none. */
function checkTypesInputs(file: string): string[] | undefined {
	const config: { tasks?: Record<string, { inputs?: string[] }> } = JSON.parse(
		readFileSync(join(workspaceRoot, file), 'utf8'),
	)

	return config.tasks?.['check-types']?.inputs
}

describe('the inputs of check-types', () => {
	it('names a file that exists', () => {
		expect(existsSync(join(workspaceRoot, SHARED_CONFIG.replace('$TURBO_ROOT$/', '')))).toBe(true)
	})

	it('are set in the root turbo.json', () => {
		expect(checkTypesInputs('turbo.json')).toBeDefined()
	})

	it.each(TURBO_FILES)('%s keeps vitest.shared.mts in each list', (file) => {
		expect(checkTypesInputs(file) ?? [SHARED_CONFIG]).toContain(SHARED_CONFIG)
	})
})
