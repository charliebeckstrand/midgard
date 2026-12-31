// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { RaceSummary } from '../components/race-summary'
import type { Candidate } from '../types'

const candidate: Candidate = {
	name: 'Ada Lovelace',
	party: 'Democratic',
	slot: 'blue',
	votes: 1234,
	percent: 60,
	winner: false,
	incumbent: false,
}

describe('a candidate in a detail row', () => {
	it('shows the party in a badge of its color, with no avatar and no swatch', () => {
		const { container } = render(
			h(RaceSummary, { candidates: [candidate], reporting: 50, called: false, detail: true }),
		)

		expect(screen.getByText('Democratic').closest('[data-slot="badge"]')?.className).toContain(
			'blue',
		)

		expect(container.querySelector('[data-slot="avatar"]')).toBeNull()

		expect(container.querySelector('[data-slot="swatch"]')).toBeNull()
	})
})
