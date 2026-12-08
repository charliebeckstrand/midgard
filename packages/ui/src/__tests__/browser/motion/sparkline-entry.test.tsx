import { describe, expect, it, vi } from 'vitest'
import { Sparkline } from '../../../components/sparkline'
import { frames, getSlot, present, renderUI, waitFor } from '../../helpers'
import { hydrateServerRender } from '../../helpers/hydrate'
import { budget } from '../helpers/wall-clock'

/** Long enough for the entry to end. */
const SETTLE = { timeout: budget(3000) }

const DATA = [1, 4, 2, 8, 5]

/** The CSS transitions that run in the subtree of `root`, by property. */
function entries(root: Element, property: string): CSSTransition[] {
	return root
		.getAnimations({ subtree: true })
		.filter((animation): animation is CSSTransition => animation instanceof CSSTransition)
		.filter((transition) => transition.transitionProperty === property)
}

/** The group of the marks, which holds the entry window. */
function marks(container: HTMLElement): Element {
	return getSlot(container, 'sparkline-marks')
}

/**
 * The CSS entry of an animated Sparkline in a real browser. The
 * reduced-motion half is `../reduced-motion/sparkline-entry.test.tsx`.
 */
describe('Sparkline entry window (real browser)', () => {
	it('grows the bars of a sparkline that the client mounts from the zero line, in sequence', async () => {
		const { container } = renderUI(
			<Sparkline data={DATA} shape="bar" width={96} height={32} aria-label="Trend" animate />,
		)

		const group = marks(container)

		expect(group).toHaveAttribute('data-entry')

		const grows = entries(group, 'scale')

		expect(grows).toHaveLength(DATA.length)

		const delays = grows.map((transition) => Number(transition.effect?.getTiming().delay ?? 0))

		expect(delays).toEqual(delays.toSorted((a, b) => a - b))

		expect(Math.max(...delays)).toBeGreaterThan(0)

		const tallest = present(container.querySelectorAll('rect')[3], 'the tallest bar')

		expect(tallest.getBoundingClientRect().height).toBeLessThan(28)

		await waitFor(() => expect(group).not.toHaveAttribute('data-entry'), SETTLE)

		// The tallest bar spans the inner box, and stands on its bottom.
		expect(tallest.getBoundingClientRect().height).toBeCloseTo(28.5, 0)
	})

	it('draws the line, fades the area, and pops the end point', async () => {
		const { container } = renderUI(
			<Sparkline data={DATA} fill endPoint aria-label="Trend" animate />,
		)

		const group = marks(container)

		const [draw] = entries(group, 'stroke-dasharray')

		// The gap is longer than the line, so no zero-length dash paints a cap at its end.
		const from = String(
			draw?.effect instanceof KeyframeEffect && draw.effect.getKeyframes()[0]?.strokeDasharray,
		)

		expect(from.split(/[\s,]+/).map(Number.parseFloat)).toEqual([0, 2])

		// The area wash and the end point.
		expect(entries(group, 'opacity')).toHaveLength(2)

		expect(entries(group, 'scale')).toHaveLength(1)

		await waitFor(() => expect(group).not.toHaveAttribute('data-entry'), SETTLE)

		expect(group.getAnimations({ subtree: true })).toEqual([])
	})

	it('moves the bars at once on a later change of the data', async () => {
		const { container, rerender } = renderUI(
			<Sparkline data={DATA} shape="bar" aria-label="Trend" animate />,
		)

		const group = marks(container)

		await waitFor(() => expect(group).not.toHaveAttribute('data-entry'), SETTLE)

		rerender(<Sparkline data={[...DATA, 9]} shape="bar" aria-label="Trend" animate />)

		await frames()

		expect(group).not.toHaveAttribute('data-entry')

		expect(group.getAnimations({ subtree: true })).toEqual([])
	})

	it('shows the marks at rest in a browser with no @starting-style', () => {
		vi.stubGlobal('CSSStartingStyleRule', undefined)

		const { container } = renderUI(
			<Sparkline data={DATA} shape="bar" width={96} height={32} aria-label="Trend" animate />,
		)

		const group = marks(container)

		expect(group).not.toHaveAttribute('data-entry')

		expect(group.getAnimations({ subtree: true })).toEqual([])

		const tallest = present(container.querySelectorAll('rect')[3], 'the tallest bar')

		expect(tallest.getBoundingClientRect().height).toBeCloseTo(28.5, 0)
	})

	it('runs no entry on the marks of a sparkline that the server painted', async () => {
		const { container } = hydrateServerRender(
			<Sparkline data={DATA} shape="bar" fill endPoint aria-label="Trend" animate />,
		)

		await frames()

		const group = marks(container)

		expect(group).not.toHaveAttribute('data-entry')

		expect(group.getAnimations({ subtree: true })).toEqual([])
	})
})
