import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { seed } from 'shared/queries'
import { Badge } from 'ui/badge'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import { ScheduleList } from '../components/schedule-list'

const picks = { 1: { g1: { team: '12', line: -3 } } }

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

vi.mock('../queries/picks-queries', () => ({
	usePicks: () => ({ data: picks }),
	useSavePicks: () => ({}),
	useDeletePicks: () => ({}),
	useWeekGames: () => ({ data: undefined, error: null }),
}))

it('shows the record of a week in a soft badge', () => {
	const html = renderToStaticMarkup(
		createElement(
			UIProvider,
			null,
			createElement(ScheduleList, {
				season: 2026,
				weeks: [
					{ number: 1, label: 'Week 1', start: '2026-09-09T07:00Z', end: '2026-09-16T06:59Z' },
				],
				picks: seed(picks),
				started: [1],
				closed: [1],
				tallies: { 1: { right: 9, wrong: 5, tie: 0, points: 12, possible: 20 } },
				current: null,
				closing: null,
			}),
		),
	)

	expect(html).toContain(
		renderToStaticMarkup(
			createElement(Badge, { variant: 'soft', color: 'green', className: 'tabular-nums' }, '9–5'),
		),
	)
})

it('puts the icon of a week button at the end of the row', () => {
	const html = renderToStaticMarkup(
		createElement(
			UIProvider,
			null,
			createElement(ScheduleList, {
				season: 2026,
				weeks: [
					{ number: 2, label: 'Week 2', start: '2026-09-16T07:00Z', end: '2026-09-23T06:59Z' },
				],
				picks: seed(picks),
				started: [],
				closed: [],
				tallies: {},
				current: null,
				closing: null,
			}),
		),
	)

	expect(html.match(/<button[^>]*aria-label="Add prediction"[^>]*>/)?.[0]).toContain(
		'data-variant="flush"',
	)
})
