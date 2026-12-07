import { describe, expect, it } from 'vitest'
import { iro } from '../../recipes/kiso/iro'
import { classNames } from '../helpers/class-stops'
import { holdRootClass } from './helpers/root-state'

/**
 * The muted rungs inside a glass parent (real paint). A glass surface has a
 * clear fill, so a muted rung there takes the `default` ink, the ink that
 * comes nearest to a fixed ratio over busy content. Outside glass, each rung
 * keeps its own ink. The parent carries the glass marker that a glass Popover
 * panel and a glass modal panel set: the `group/glass` class and `data-glass`.
 */
const rungs = {
	'muted text': iro.text.muted,
	'muted text on a wash': iro.on.wash.muted,
} as const

const names = Object.keys(rungs) as (keyof typeof rungs)[]

/** Renders a text with `classes`, inside a glass parent when `glass` is true, and gives its computed color. The nodes go before the function returns. */
function paint(classes: readonly string[], glass: boolean): string {
	const parent = document.createElement('div')

	if (glass) {
		parent.className = 'group/glass'

		parent.dataset.glass = ''
	}

	const text = document.createElement('span')

	text.className = classNames([classes]).join(' ')

	text.textContent = 'Text'

	parent.append(text)

	document.body.append(parent)

	const color = getComputedStyle(text).color

	parent.remove()

	return color
}

describe('muted ink inside a glass parent (real browser)', () => {
	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		it.each(names)('paints the %s with the default ink on glass', (name) => {
			if (mode === 'dark') holdRootClass('dark')

			expect(paint(rungs[name], true)).toBe(paint(iro.text.default, true))
		})

		it.each(names)('keeps the ink of the %s off glass', (name) => {
			if (mode === 'dark') holdRootClass('dark')

			expect(paint(rungs[name], false)).not.toBe(paint(iro.text.default, false))
		})
	})
})
