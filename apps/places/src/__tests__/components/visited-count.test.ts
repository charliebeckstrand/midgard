// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { VisitedCount } from '../../components/visited-count'
import { UNITED_STATES, WORLD } from '../../utilities/places-view'

const visited = { countries: new Set([UNITED_STATES, 'France']), states: new Set(['Oregon']) }

describe('VisitedCount', () => {
	it('shows the count over the world', () => {
		render(h(VisitedCount, { view: WORLD, visited }))

		expect(screen.getByText('2 countries, 1 state visited')).toBeInTheDocument()
	})

	it('renders nothing in a view cut to one region', () => {
		const { container } = render(
			h(VisitedCount, { view: { country: 'France', state: null }, visited }),
		)

		expect(container).toBeEmptyDOMElement()
	})
})
