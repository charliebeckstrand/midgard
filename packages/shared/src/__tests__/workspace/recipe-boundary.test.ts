import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isSourceFile } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, workspaceKey } from './roots'

// The recipes of ui are internal to the package (CONVENTIONS.md §9.1), so no
// app, `auth`, or `shared` imports from `ui/recipes`. The scan also reads the
// test trees, which `walkSource` prunes, so it keeps its own walk.

/** Visit each file under `dir`, the test trees included. */
function walk(dir: string, visit: (file: string, content: string) => void): void {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
			continue
		}

		const path = join(dir, entry.name)

		if (entry.isDirectory()) {
			walk(path, visit)
		} else if (entry.isFile()) {
			visit(path, readFileSync(path, 'utf8'))
		}
	}
}

describe('recipe import boundary', () => {
	it('no app or sibling package imports from ui/recipes/*', () => {
		const offenders: string[] = []

		for (const root of CONSUMER_ROOTS) {
			walk(root, (file, content) => {
				if (!isSourceFile(file)) return

				if (/from\s+['"]ui\/recipes(?:\/|['"])/.test(content)) offenders.push(workspaceKey(file))
			})
		}

		expect(offenders, `external imports of ui/recipes: ${offenders.join(', ')}`).toEqual([])
	})
})
