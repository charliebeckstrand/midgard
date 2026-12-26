// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { LevelView } from '../components/level-view'
import { findElections } from '../elections/registry'
import type { ListedElection } from '../utilities/levels'
import { electionDays } from '../utilities/levels'

const elections = findElections('2026').map(
	(election): ListedElection => ({ ...election, status: 'past' }),
)

describe('the calendar of a level page', () => {
	it('shows the elections of the month that the reader moves to', () => {
		render(h(LevelView, { elections, flags: {}, days: electionDays(elections) }))

		const step = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

		fireEvent.click(screen.getByRole('radio', { name: 'Calendar' }))

		expect(screen.getByRole('heading', { name: 'November 3, 2026' })).toBeInTheDocument()

		step('Previous month')

		expect(screen.getByRole('heading', { name: 'October 4, 2026' })).toBeInTheDocument()

		expect(screen.getByRole('link', { name: /General Election/ })).toBeInTheDocument()

		expect(screen.getByRole('option', { selected: true })).toHaveTextContent('4')

		step('Previous month')

		expect(screen.getByText('No elections this month')).toBeInTheDocument()

		expect(screen.queryByRole('link')).toBeNull()

		step('Next month')

		expect(screen.getByRole('heading', { name: 'October 4, 2026' })).toBeInTheDocument()
	})
})
