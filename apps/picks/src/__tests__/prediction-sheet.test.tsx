// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import { PredictionSheet } from '../components/prediction-sheet'
import type { Week } from '../types'
import { game } from './fixtures'

const upcoming = game({ id: 'g1', kickoff: '2099-09-10T00:20Z' })

vi.mock('../queries/picks-queries', () => ({
	useWeekGames: () => ({ data: [upcoming], error: null }),
}))

const week: Week = {
	number: 1,
	label: 'Week 1',
	start: '2099-09-09T07:00Z',
	end: '2099-09-16T06:59Z',
}

/**
 * A postponed game can move to another week. Its pick then stays in the stored
 * picks of the week, and the route refuses a pick of a game that the week does
 * not have.
 */
it('sends no pick of a game that left the week', async () => {
	const onSubmit = vi.fn(async () => undefined)

	render(
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={week}
				picks={{ 1: { g1: { team: '12', line: -3 }, moved: { team: '9', line: 1 } } }}
				onOpenChange={() => {}}
				onSubmit={onSubmit}
			/>
		</UIProvider>,
	)

	await act(async () => {
		fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
	})

	expect(onSubmit).toHaveBeenCalledExactlyOnceWith(1, { g1: '12' })
})
