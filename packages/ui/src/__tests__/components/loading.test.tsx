import { describe, expect, it } from 'vitest'
import { Loading } from '../../components/loading'
import { bySlot, renderUI, screen } from '../helpers'

const VARIANTS = ['spinner', 'dots', 'grid', 'ripple'] as const

describe.each(VARIANTS)('Loading variant="%s"', (variant) => {
	it(`renders an output with data-slot="loading-${variant}" and a default sr-only label of "Loading"`, () => {
		const { container } = renderUI(<Loading variant={variant} />)

		expect(bySlot(container, `loading-${variant}`)?.tagName).toBe('OUTPUT')

		expect(screen.getByText('Loading')).toHaveClass('sr-only')
	})

	it('accepts a custom label', () => {
		renderUI(<Loading variant={variant} label="Saving" />)

		expect(screen.getByText('Saving')).toBeInTheDocument()
	})
})

describe.each(['dots', 'grid', 'ripple'] as const)('Loading variant="%s"', (variant) => {
	it('takes the data-slot of a consumer', () => {
		const { container } = renderUI(<Loading variant={variant} data-slot="custom" />)

		expect(bySlot(container, 'custom')?.tagName).toBe('OUTPUT')
	})
})

describe('Loading', () => {
	it('renders the spinner when no variant is given', () => {
		const { container } = renderUI(<Loading />)

		expect(bySlot(container, 'loading-spinner')).toBeInTheDocument()
	})
})

describe('Loading variant="spinner"', () => {
	it('renders an aria-hidden SVG spinner graphic', () => {
		const { container } = renderUI(<Loading />)

		expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
	})

	it('gates the spin animation behind motion-safe (WCAG 2.3.3)', () => {
		const { container } = renderUI(<Loading />)

		// Rests as a static glyph under prefers-reduced-motion rather than spinning.
		expect(bySlot(container, 'loading-spinner')?.className).toContain('motion-safe:animate-spin')
	})

	it('keeps its anchor when a consumer passes another data-slot, as the sidebar reads it', () => {
		const { container } = renderUI(<Loading data-slot="custom" />)

		expect(bySlot(container, 'loading-spinner')).toBeInTheDocument()
	})
})

describe('Loading variant="dots"', () => {
	it('renders three aria-hidden dots', () => {
		const { container } = renderUI(<Loading variant="dots" />)

		expect(
			bySlot(container, 'loading-dots')?.querySelectorAll('[aria-hidden="true"]'),
		).toHaveLength(3)
	})
})

/** The animation delay of each element of `selector`, in document order. */
function delays(container: HTMLElement, selector: string) {
	return [...container.querySelectorAll(selector)].map(
		(element) => element.getAttribute('class')?.match(/animation-delay:(-?\d+ms)/)?.[1],
	)
}

describe('Loading variant="grid"', () => {
	it('renders nine aria-hidden cells', () => {
		const { container } = renderUI(<Loading variant="grid" />)

		const cells = container.querySelectorAll('[data-slot="loading-cell"]')

		expect(cells).toHaveLength(9)

		for (const cell of cells) expect(cell).toHaveAttribute('aria-hidden', 'true')
	})

	it('delays each cell by its diagonal, so the wave crosses the grid from the start corner', () => {
		const { container } = renderUI(<Loading variant="grid" />)

		const cells = delays(container, '[data-slot="loading-cell"]')

		const rows = [0, 3, 6].map((start) => cells.slice(start, start + 3))

		expect(rows).toEqual([
			['-600ms', '-450ms', '-300ms'],
			['-450ms', '-300ms', '-150ms'],
			['-300ms', '-150ms', '0ms'],
		])
	})
})

describe('Loading variant="ripple"', () => {
	it('renders two rings in an aria-hidden SVG, the second half a cycle after the first', () => {
		const { container } = renderUI(<Loading variant="ripple" />)

		expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

		expect(delays(container, 'circle')).toEqual([undefined, '-800ms'])
	})
})
