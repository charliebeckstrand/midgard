// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LevelView } from '../components/level-view'
import { findElections } from '../elections/registry'
import type { ListedElection } from '../utilities/levels'
import { electionDays } from '../utilities/levels'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const elections = findElections('2026').map(
	(election): ListedElection => ({ ...election, status: 'past' }),
)

const view = () => h(LevelView, { elections, flags: {}, days: electionDays(elections) })

beforeEach(() => window.history.replaceState(null, '', '/2026'))

describe('the view of a level page', () => {
	it('opens on the list, and writes a switch over the history entry', () => {
		render(view())

		expect(screen.getByRole('tab', { name: 'List', selected: true })).toBeInTheDocument()

		const entries = window.history.length

		fireEvent.click(screen.getByRole('tab', { name: 'Calendar' }))

		expect(screen.getByRole('button', { name: 'Next month' })).toBeInTheDocument()

		expect(window.location.search).toBe('?view=calendar')

		fireEvent.click(screen.getByRole('tab', { name: 'List' }))

		expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull()

		expect(`${window.location.pathname}${window.location.search}`).toBe('/2026')

		expect(window.history).toHaveLength(entries)
	})

	it('moves only the focus with an arrow key, and keeps the view and the address', () => {
		render(view())

		const list = screen.getByRole('tab', { name: 'List' })

		list.focus()

		fireEvent.keyDown(list, { key: 'ArrowRight' })

		expect(screen.getByRole('tab', { name: 'Calendar' })).toHaveFocus()

		expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull()

		expect(window.location.search).toBe('')
	})

	it('renders the calendar of the address on the server', () => {
		window.history.replaceState(null, '', '/2026?view=calendar')

		expect(renderToString(view())).toContain('aria-label="Next month"')
	})

	it('opens the list for a view that the page does not have', () => {
		window.history.replaceState(null, '', '/2026?view=counties')

		render(view())

		expect(screen.getByRole('tab', { name: 'List', selected: true })).toBeInTheDocument()
	})
})

describe('the calendar of a level page', () => {
	it('shows the elections of the month that the reader moves to', () => {
		render(view())

		const step = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

		fireEvent.click(screen.getByRole('tab', { name: 'Calendar' }))

		expect(screen.getByRole('heading', { name: 'November 3, 2026' })).toBeInTheDocument()

		step('Previous month')

		expect(screen.getByRole('heading', { name: 'October 4, 2026' })).toBeInTheDocument()

		expect(screen.getByRole('link', { name: /General Election/ })).toBeInTheDocument()

		expect(screen.getByRole('option', { selected: true })).toHaveTextContent('4')

		step('Previous month')

		expect(screen.queryByRole('heading')).toBeNull()

		expect(screen.queryByRole('link')).toBeNull()

		step('Next month')

		expect(screen.getByRole('heading', { name: 'October 4, 2026' })).toBeInTheDocument()
	})
})
