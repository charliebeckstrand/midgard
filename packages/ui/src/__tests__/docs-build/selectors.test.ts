import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { expect, it } from 'vitest'
import { CLIENT_DIR } from '../../../scripts/docs/build'
import { unwrapSelector } from '../../docs/plugin/selectors'

// The build removes the `:is()` that the variants of Tailwind put at the start
// of a selector, in the full stylesheet and in the critical CSS of each page
// (`writeCriticalCss`). A selector that keeps such an `:is()` makes the
// browser test its rule on each element.

/** The directory of the hashed chunks and assets of the build. */
const ASSETS_DIR = path.join(CLIENT_DIR, 'assets')

it('leaves no selector that it can unwrap in a stylesheet of the build', () => {
	const sheets = fs.globSync('{app,critical}-*.css', { cwd: ASSETS_DIR })

	expect(sheets.length).toBeGreaterThan(1)

	const kept = sheets.flatMap((sheet) => {
		const selectors: string[] = []

		postcss.parse(fs.readFileSync(path.join(ASSETS_DIR, sheet), 'utf8')).walkRules((rule) => {
			selectors.push(...rule.selectors.filter((selector) => unwrapSelector(selector) !== selector))
		})

		return selectors.map((selector) => `${sheet}: ${selector}`)
	})

	expect(kept).toEqual([])
})
