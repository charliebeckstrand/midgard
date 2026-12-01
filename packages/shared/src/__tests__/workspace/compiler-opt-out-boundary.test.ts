import { isSourceFile, walkSource } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, workspaceKey } from './roots'

// The apps compile with the React Compiler (`reactCompiler` in `auth/config`).
// The compiler caches on the dependencies that the lint reads, so a suppressed
// lint hides a stale value (CONVENTIONS.md §10.7). The scan reads the apps and
// the packages that they render. `compiler-opt-out-boundary.test.ts` of ui
// holds the rule in ui.

// A suppression of the dependency lint: for one line, for a range
// (`-start`), or for the file (`-all`). The pattern joins its parts, so this
// file does not match itself.
const DEPENDENCY_IGNORE = new RegExp(
	['biome', 'ignore(?:-all|-start)? lint/correctness/useExhaustive'].join('-'),
)

describe('React Compiler suppressions', () => {
	it('no compiled source suppresses the exhaustive dependency lint', () => {
		const found: string[] = []

		for (const root of CONSUMER_ROOTS) {
			walkSource(
				root,
				(file, content) => {
					if (DEPENDENCY_IGNORE.test(content)) found.push(workspaceKey(file))
				},
				undefined,
				isSourceFile,
			)
		}

		expect(found, 'list what the effect or the memo reads (CONVENTIONS.md §10.7)').toEqual([])
	})
})
