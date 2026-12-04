// @vitest-environment node

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { srcDir, srcRelative } from '../helpers/walk-source'

/**
 * The focus color is `focus-600` on light and `focus-500` on dark
 * (`sen/focus.ts`). The two colors follow the Focus setting of the reader
 * (`core/focus`), and they are blue-600 and blue-500 by default. Blue-600 on
 * dark is below 3:1 against a dark popover, a dark field, and a dark soft fill
 * (WCAG 1.4.11). A recipe that paints its own focus mark must thus give each
 * focus class of `focus-600` a `dark:` class of `focus-500` with the same
 * variants. A focus class in blue does not follow the setting, so no recipe
 * has one. This scan reads each recipe file, because a recipe can paint the
 * focus with any variant, and a list of the recipes would miss a new one.
 */

const recipesDir = join(srcDir, 'recipes')

/** Each `.ts` file under `dir`, at any depth. */
function walk(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name)

		if (entry.isDirectory()) return walk(path)

		return entry.name.endsWith('.ts') ? [path] : []
	})
}

/** A class of light `focus-600` with a focus variant, such as `focus-visible:outline-focus-600`. */
const LIGHT_FOCUS = /(?<![\w:-])(?!dark:)[^\s'"`]*focus[^\s'"`]*-focus-600(?![\w-])/g

/** A class of blue with a focus variant, such as `focus-visible:outline-blue-600`. */
const BLUE_FOCUS = /(?<![\w:-])[^\s'"`]*focus[^\s'"`]*-blue-(?:500|600)(?![\w-])/g

describe('Dark focus color', () => {
	it('gives each focus-600 focus class of a recipe a dark focus-500 class', () => {
		const missing: string[] = []

		for (const file of walk(recipesDir)) {
			const source = readFileSync(file, 'utf8')

			for (const [light] of source.matchAll(LIGHT_FOCUS)) {
				const dark = `dark:${light.replace(/-focus-600$/, '-focus-500')}`

				if (!source.includes(dark)) missing.push(`${srcRelative(file)}: ${light}`)
			}
		}

		expect(missing).toEqual([])
	})

	it('paints no focus class of a recipe in blue, which does not follow the Focus setting', () => {
		const blue = walk(recipesDir).flatMap((file) =>
			[...readFileSync(file, 'utf8').matchAll(BLUE_FOCUS)].map(
				([match]) => `${srcRelative(file)}: ${match}`,
			),
		)

		expect(blue).toEqual([])
	})
})
