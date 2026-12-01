import { join } from 'node:path'
import { compileDescriptors } from 'ui/scripts/intl/loader'
import { isSourceFile, walkSource } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { workspaceKey, workspaceRoot } from './roots'

// Precompiled messages. The Next build of each app runs the message loader of
// ui on each module that defines messages, and it gives the bundle no message
// parser. The loader stops the build when it cannot precompile a descriptor.
// This check runs the loader on each module of `shared` and of the apps, so
// that such a module fails here first. `intl-precompile-boundary.test.ts` of ui
// proves the loader and runs it on ui.

const SCAN_ROOTS = [join(workspaceRoot, 'packages', 'shared', 'src'), join(workspaceRoot, 'apps')]

describe('intl precompile boundary', () => {
	it('precompiles each module that a build bundles', () => {
		const failures: string[] = []

		let compiled = 0

		for (const root of SCAN_ROOTS) {
			walkSource(
				root,
				(file, content) => {
					try {
						if (compileDescriptors(content, file) !== content) compiled++
					} catch (error) {
						failures.push(`${workspaceKey(file)}: ${(error as Error).message}`)
					}
				},
				undefined,
				(file) => isSourceFile(file) && !/\.test\.[cm]?tsx?$/.test(file),
			)
		}

		expect(compiled).toBeGreaterThan(0)

		expect(
			failures,
			'modules with a descriptor that the loader cannot precompile (give each `defineMessage` and `defineMessages` call an object literal, with a string literal as each `defaultMessage`):',
		).toEqual([])
	})
})
