import { join } from 'node:path'
import { stripSourceComments, walkSource } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { workspaceKey, workspaceRoot } from './roots'

// A step variant of ui, such as `density-md:p-3`, has no plugin, so Tailwind
// writes no CSS for it and gives no error. This check holds the apps and
// `shared` to the rule. `density-native-boundary.test.ts` of ui holds it in ui
// and proves the pattern.

const STEP_VARIANT = /(?<![\w-])density-(?:xs|sm|md|lg|xl|\[[a-z,]+\]):/

/** The trees whose classes Tailwind reads: each app and the source of `shared`. */
const SCAN_ROOTS = [join(workspaceRoot, 'apps'), join(workspaceRoot, 'packages', 'shared', 'src')]

describe('density step variants', () => {
	it('no app or source of shared uses a step variant', () => {
		const files: { file: string; code: string }[] = []

		for (const root of SCAN_ROOTS) {
			walkSource(
				root,
				(file, content) => {
					const code = file.endsWith('.css')
						? content.replace(/\/\*[\s\S]*?\*\//g, '')
						: stripSourceComments(content)

					files.push({ file: workspaceKey(file), code })
				},
				undefined,
				(file) => /\.(?:tsx?|mts|css|mdx)$/.test(file),
			)
		}

		expect(files.length).toBeGreaterThan(100)

		expect(
			files.filter(({ code }) => STEP_VARIANT.test(code)).map(({ file }) => file),
			'Tailwind writes no CSS for a step variant such as density-md:p-3. Write a stepped class, such as density-p-[1,2,3,4,5]',
		).toEqual([])
	})
})
