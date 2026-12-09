import { describe, expect, it } from 'vitest'
import { ShinyText } from '../../components/shiny-text'
import { ROOT_REDUCED_MOTION_CLASS } from '../../core/motion/root'
import { bySlot, renderUI } from '../helpers'
import { holdRootClass } from './helpers/root-state'

/**
 * Real-browser check of the ShinyText sweep. A CSS animation of
 * `ui/tailwind.css` runs the sweep, behind `motion-safe:`. The class is on
 * from the first render, and the sweep pauses while the text is off screen.
 */
describe('ShinyText sweep (real browser)', () => {
	function readSweep(container: HTMLElement) {
		const text = bySlot(container, 'shiny-text')

		if (!text) throw new Error('expected the text')

		return () => text.getAnimations().map((animation) => (animation as CSSAnimation).animationName)
	}

	it('runs the sweep while the text is in view', async () => {
		const { container } = renderUI(<ShinyText>Shine</ShinyText>)

		const sweep = readSweep(container)

		await expect.poll(sweep).toEqual(['shiny-text'])
	})

	// The browser of the suite asks for no reduction, so the Motion setting of
	// the root reduces motion here. `reduced-motion/shiny-text-sweep.test.tsx`
	// holds the case of the platform setting.
	it('runs no sweep under reduced motion', async () => {
		holdRootClass(ROOT_REDUCED_MOTION_CLASS)

		const { container } = renderUI(<ShinyText>Shine</ShinyText>)

		const sweep = readSweep(container)

		// The class is on from the first render, so the empty list means that
		// the root setting holds the sweep.
		expect(bySlot(container, 'shiny-text')).toHaveClass('motion-safe:animate-shiny-text')

		expect(sweep()).toEqual([])
	})

	it('pauses the sweep while the text is off screen', async () => {
		const { container } = renderUI(
			<>
				<div style={{ height: '300vh' }} />
				<ShinyText>Shine</ShinyText>
			</>,
		)

		const text = bySlot(container, 'shiny-text')

		await expect.poll(() => text?.getAnimations()[0]?.playState).toBe('paused')
	})

	// The text is transparent, and the gradient alone paints the glyphs. A print
	// with no background graphics drops the gradient, so the span must keep it.
	it('keeps the gradient in print, so the text does not disappear', () => {
		const { container } = renderUI(<ShinyText>Shine</ShinyText>)

		const text = bySlot(container, 'shiny-text')

		if (!text) throw new Error('expected the text')

		expect(getComputedStyle(text).printColorAdjust).toBe('exact')
	})
})
