import { describe, expect, it } from 'vitest'
import { LoadingDots, LoadingGrid, LoadingSpinner } from '../../components/loading'
import { bySlot, renderUI, screen } from '../helpers'

describe.each([
	['LoadingDots', LoadingDots, 'loading-dots'],
	['LoadingGrid', LoadingGrid, 'loading-grid'],
	['LoadingSpinner', LoadingSpinner, 'loading-spinner'],
] as const)('%s', (_name, Loading, slot) => {
	it(`renders an output with data-slot="${slot}" and a default sr-only label of "Loading"`, () => {
		const { container } = renderUI(<Loading />)

		expect(bySlot(container, slot)?.tagName).toBe('OUTPUT')

		expect(screen.getByText('Loading')).toHaveClass('sr-only')
	})

	it('accepts a custom label', () => {
		renderUI(<Loading label="Saving" />)

		expect(screen.getByText('Saving')).toBeInTheDocument()
	})
})

describe('LoadingDots', () => {
	it('renders three aria-hidden dots', () => {
		const { container } = renderUI(<LoadingDots />)

		const dots = bySlot(container, 'loading-dots')

		expect(dots?.querySelectorAll('[aria-hidden="true"]')).toHaveLength(3)
	})
})

describe('LoadingGrid', () => {
	it('renders nine aria-hidden cells', () => {
		const { container } = renderUI(<LoadingGrid />)

		const cells = bySlot(container, 'loading-grid')?.querySelectorAll('[data-slot="loading-cell"]')

		expect(cells).toHaveLength(9)

		for (const cell of cells ?? []) expect(cell).toHaveAttribute('aria-hidden', 'true')
	})

	it('delays each cell by its diagonal, so the wave crosses the grid from the start corner', () => {
		const { container } = renderUI(<LoadingGrid />)

		const delays = [...container.querySelectorAll('[data-slot="loading-cell"]')].map(
			(cell) => cell.className.match(/animation-delay:(-?\d+ms)/)?.[1],
		)

		expect(delays).toEqual([
			'-600ms',
			'-450ms',
			'-300ms',
			'-450ms',
			'-300ms',
			'-150ms',
			'-300ms',
			'-150ms',
			'0ms',
		])
	})
})

describe('LoadingSpinner', () => {
	it('renders an SVG spinner graphic', () => {
		const { container } = renderUI(<LoadingSpinner />)

		const svg = container.querySelector('svg')

		expect(svg).toBeInTheDocument()

		expect(svg).toHaveAttribute('aria-hidden', 'true')
	})

	it('gates the spin animation behind motion-safe (WCAG 2.3.3)', () => {
		const { container } = renderUI(<LoadingSpinner />)

		const spinner = bySlot(container, 'loading-spinner')

		// Rests as a static glyph under prefers-reduced-motion rather than spinning.
		expect(spinner?.className).toContain('motion-safe:animate-spin')
	})

	it('keeps its anchor when a consumer passes another data-slot, as the sidebar reads it', () => {
		const { container } = renderUI(<LoadingSpinner data-slot="custom" />)

		expect(bySlot(container, 'loading-spinner')).toBeInTheDocument()
	})
})
