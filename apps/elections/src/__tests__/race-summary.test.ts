// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CandidateList, RaceSummary } from '../components/race-summary'
import type { Candidate } from '../types'
import { stubBox } from './fixtures/measured-box'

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
	it('shows the incumbent button name on tap without a duplicate description', async () => {
		stubBox(400, 400)

		const matchMedia = window.matchMedia

		vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
			Object.assign(matchMedia(query), { matches: query === '(hover: none)' }),
		)

		render(h(CandidateList, { candidates: [{ ...candidate, incumbent: true }], detail: true }))

		const button = screen.getByRole('button', { name: 'Incumbent' })

		expect(screen.queryByRole('img', { name: 'Incumbent' })).toBeNull()

		fireEvent.click(button)

		expect((await screen.findByRole('tooltip')).textContent).toBe('Incumbent')

		expect(button).not.toHaveAccessibleDescription()
	})

	it('puts the share in the row of the name, and the votes in the row of the party', () => {
		render(h(CandidateList, { candidates: [candidate], detail: true }))

		const rows = Array.from(screen.getByRole('listitem').firstElementChild?.children ?? [])

		expect(rows).toHaveLength(2)

		const [first, second] = rows

		expect(first).toHaveTextContent('Ada Lovelace')

		expect(first).toHaveTextContent('60.00%')

		expect(second).toHaveTextContent('Democratic')

		expect(second).toHaveTextContent('1,234')
	})

	it.each(['#ffcc00', 'light-dark(#30306c, #7c7cd6)'])(
		'shows a party with the color %s as a swatch in a neutral badge',
		(slot) => {
			render(h(CandidateList, { candidates: [{ ...candidate, party: 'PSB', slot }], detail: true }))

			const badge = screen.getByText('PSB').closest('[data-slot="badge"]')

			expect(badge?.querySelector('[data-slot="swatch"]')).not.toBeNull()

			expect(badge?.className).toContain('zinc')
		},
	)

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
