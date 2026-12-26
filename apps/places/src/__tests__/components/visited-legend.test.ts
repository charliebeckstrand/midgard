// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { VisitedLegendProps } from '../../components/visited-legend'
import { VisitedLegend } from '../../components/visited-legend'
import { UNITED_STATES, WORLD } from '../../utilities/places-view'

const visited = { countries: new Set([UNITED_STATES, 'France']), states: new Set(['Oregon']) }

function renderLegend(fields: Partial<VisitedLegendProps> = {}) {
	const onTintedChange = vi.fn<VisitedLegendProps['onTintedChange']>()

	const view = render(
		h(VisitedLegend, { view: WORLD, visited, tinted: true, onTintedChange, ...fields }),
	)

	return { ...view, onTintedChange }
}

describe('VisitedLegend', () => {
	it.each([true, false])('shows the count, and asks for the other state from %s', (tinted) => {
		const { onTintedChange } = renderLegend({ tinted })

		const entry = screen.getByRole('button', { name: '2 countries, 1 state visited' })

		expect(entry).toHaveAttribute('aria-pressed', String(tinted))

		fireEvent.click(entry)

		expect(onTintedChange).toHaveBeenCalledExactlyOnceWith(!tinted)
	})

	// The look of an entry that is off in the legend of a chart.
	it('strikes the label and dims the swatch while the tint is off', () => {
		renderLegend({ tinted: false })

		const entry = screen.getByRole('button')

		expect(screen.getByText(/visited$/)).toHaveClass('in-[[aria-pressed=false]]:line-through')

		expect(entry.querySelector('[data-slot="swatch"]')).toHaveClass(
			'in-[[aria-pressed=false]]:opacity-40',
		)
	})

	it('renders nothing in a view cut to one region', () => {
		const { container } = renderLegend({ view: { country: 'France', state: null } })

		expect(container).toBeEmptyDOMElement()
	})
})
