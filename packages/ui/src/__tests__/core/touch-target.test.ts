// @vitest-environment node
import { compile } from '@tailwindcss/node'
import { describe, expect, it } from 'vitest'
import { cn } from '../../core/cn'
import { noop } from '../../utilities/noop'
import { uiRoot } from '../helpers/walk-source'

/** Builds the CSS of `classes` with the Tailwind extensions of ui. */
async function buildCss(classes: string[]) {
	const compiler = await compile(`@import 'tailwindcss';\n@import './styles/tailwind.css';`, {
		base: uiRoot,
		onDependency: noop,
	})

	return compiler.build(classes)
}

/** The text with each run of white space as one space. */
const squeeze = (text: string) => text.replaceAll(/\s+/g, ' ')

/**
 * The touch target utility draws the hit area of a host as its `::before` box
 * (`core/touch/target.ts`). The browser suites measure the box. These cases
 * hold the CSS that the box comes from.
 */
describe('the touch target utility', () => {
	it('draws a centered box with no paint that takes pointer events', async () => {
		const css = squeeze(await buildCss(['touch-target']))

		for (const declaration of [
			".touch-target::before { content: '';",
			'position: absolute;',
			'left: 50%;',
			'top: 50%;',
			'translate: -50% -50%;',
			'pointer-events: auto;',
		])
			expect(css).toContain(declaration)
	})

	it('floors the box at 24px, and at 44px on a coarse pointer', async () => {
		const css = squeeze(await buildCss(['touch-target']))

		expect(css).toContain('--touch-target-floor: 1.5rem;')

		expect(css).toContain('@media (pointer: coarse) { --touch-target-floor: 2.75rem; }')
	})

	it('caps each axis at the host plus the gap of the container, else at the floor, and fills the gap on a tiled axis', async () => {
		const css = squeeze(await buildCss(['touch-target']))

		expect(css).toContain(
			'width: max(100% + var(--touch-target-gap-x, 0px) * var(--touch-target-tile-x, 0), min(var(--touch-target-floor), 100% + var(--touch-target-gap-x, var(--touch-target-floor))));',
		)

		expect(css).toContain(
			'height: max(100% + var(--touch-target-gap-y, 0px) * var(--touch-target-tile-y, 0), min(var(--touch-target-floor), 100% + var(--touch-target-gap-y, var(--touch-target-floor))));',
		)
	})

	it('stays beside a touch action utility', () => {
		expect(cn('touch-none', 'touch-target')).toBe('touch-none touch-target')
	})
})
