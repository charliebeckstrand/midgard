// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, expect, it, vi } from 'vitest'
import { PredictionSheet } from '../components/prediction-sheet'
import type { Spread, Week } from '../types'
import { game, team } from './fixtures'

const upcoming = game({ id: 'g1', kickoff: '2099-09-10T00:20Z' })

let games: (typeof upcoming)[] | undefined = [upcoming]

afterEach(() => {
	games = [upcoming]
})

vi.mock('../queries/picks-queries', () => ({
	useWeekGames: () => ({ data: games, error: null }),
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

it('has one Close, the X in its header, while the games load', () => {
	games = undefined

	render(
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={week}
				picks={{}}
				onOpenChange={() => {}}
				onSubmit={async () => {}}
			/>
		</UIProvider>,
	)

	expect(screen.getByText('Loading the games…')).toBeInTheDocument()

	const close = screen.getByRole('button', { name: 'Close' })

	expect(close.closest('[data-slot="sheet-header"]')).not.toBeNull()
})

it('shows that the save button is busy while a save is in flight', async () => {
	let finish: () => void = () => {}

	const save = new Promise<void>((resolve) => {
		finish = resolve
	})

	render(
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={week}
				picks={{ 1: { g1: { team: '12', line: -3 } } }}
				onOpenChange={() => {}}
				onSubmit={() => save}
			/>
		</UIProvider>,
	)

	const button = screen.getByRole('button', { name: 'Save changes' })

	await act(async () => {
		fireEvent.click(button)
	})

	expect(button).toHaveAttribute('aria-busy', 'true')

	await act(async () => finish())

	expect(button).not.toHaveAttribute('aria-busy')
})

/** Opens the sheet on one game with a stored pick, and picks the other side. */
async function changePick(spread: Spread | null, save: () => Promise<unknown> = async () => {}) {
	const onOpenChange = vi.fn()

	const onSubmit = vi.fn(save)

	upcoming.spread = spread

	render(
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={week}
				picks={{ 1: { g1: { team: '12', line: -3 } } }}
				onOpenChange={onOpenChange}
				onSubmit={onSubmit}
			/>
		</UIProvider>,
	)

	await act(async () => {
		fireEvent.click(screen.getByRole('button', { name: /BUF/ }))
	})

	return { onOpenChange, onSubmit }
}

const press = (name: string) =>
	act(async () => {
		fireEvent.click(await screen.findByRole('button', { name }))
	})

it('asks before Cancel loses a new pick', async () => {
	const { onOpenChange } = await changePick({ favorite: '12', points: 3 })

	await press('Cancel')

	expect(screen.getByText('Discard unsaved changes?')).toBeInTheDocument()

	expect(onOpenChange).not.toHaveBeenCalled()

	await press('Discard')

	expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
})

it('still asks after the reader keeps editing picks with no line', async () => {
	const { onOpenChange, onSubmit } = await changePick(null)

	await press('Save changes')

	await press('Keep editing')

	expect(onSubmit).not.toHaveBeenCalled()

	await press('Cancel')

	expect(await screen.findByText('Discard unsaved changes?')).toBeInTheDocument()

	expect(onOpenChange).not.toHaveBeenCalled()
})

it('shows the message of a refused save outside the list that scrolls', async () => {
	const { onOpenChange } = await changePick({ favorite: '12', points: 3 }, async () => {
		throw new Error('The picks did not save.')
	})

	await press('Save changes')

	const alert = screen.getByRole('alert')

	expect(alert).toHaveTextContent('The picks did not save.')

	expect(alert.closest('[data-slot="sheet-footer"]')).not.toBeNull()

	expect(onOpenChange).not.toHaveBeenCalled()
})

it('stays open after a refused save that has no message', async () => {
	const { onOpenChange } = await changePick({ favorite: '12', points: 3 }, async () => {
		throw new Error('')
	})

	await press('Save changes')

	expect(screen.getByRole('alert')).toHaveTextContent('The save did not complete. Try again.')

	expect(onOpenChange).not.toHaveBeenCalled()
})

it('closes after a save', async () => {
	const { onOpenChange } = await changePick({ favorite: '12', points: 3 })

	await press('Save changes')

	expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
})

it('keeps the sheet of another week open when an earlier save ends', async () => {
	let finish: () => void = () => {}

	const save = new Promise<void>((resolve) => {
		finish = resolve
	})

	const onOpenChange = vi.fn()

	const sheet = (shown: Week) => (
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={shown}
				picks={{ 1: { g1: { team: '12', line: -3 } } }}
				onOpenChange={onOpenChange}
				onSubmit={() => save}
			/>
		</UIProvider>
	)

	const { rerender } = render(sheet(week))

	await press('Save changes')

	rerender(sheet({ ...week, number: 2, label: 'Week 2' }))

	await act(async () => finish())

	expect(onOpenChange).not.toHaveBeenCalled()
})

it('moves the focus to the first game with no pick after a refused save', async () => {
	const later = { ...upcoming, spread: { favorite: '12', points: 3 } }

	games = [
		later,
		{ ...later, id: 'g2', away: team({ id: '8', name: 'Detroit Lions' }) },
		{ ...later, id: 'g3', away: team({ id: '9', name: 'Green Bay Packers' }) },
	]

	const onSubmit = vi.fn(async () => undefined)

	render(
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={week}
				picks={{ 1: { g1: { team: '12', line: -3 } } }}
				onOpenChange={() => {}}
				onSubmit={onSubmit}
			/>
		</UIProvider>,
	)

	await press('Save changes')

	const group = screen.getByRole('group', { name: /Detroit Lions/ })

	expect(group).toContainElement(document.activeElement as HTMLElement)

	expect(group).toHaveAccessibleDescription('Pick a side.')

	expect(onSubmit).not.toHaveBeenCalled()
})

it('shows a postponed game as each other locked game, with no badge', () => {
	const later = { ...upcoming, spread: { favorite: '12', points: 3 } }

	const list = () => {
		const { unmount } = render(
			<UIProvider>
				<PredictionSheet
					season={2026}
					week={week}
					picks={{}}
					onOpenChange={() => {}}
					onSubmit={async () => undefined}
				/>
			</UIProvider>,
		)

		const badge = screen.queryByText('Postponed')

		const field = screen
			.getByRole('group', { name: /Buffalo Bills/ })
			.closest('[data-slot="field"]')

		const classes = [field?.className, field?.parentElement?.className]

		unmount()

		return { badge, classes }
	}

	games = [later]

	const open = list()

	games = [
		later,
		{ ...later, id: 'g2', state: 'postponed', away: team({ id: '8', name: 'Detroit Lions' }) },
	]

	const off = list()

	expect(off.badge).toBeNull()

	expect(off.classes).toEqual(open.classes)
})

it('shows no pending line for a postponed game', () => {
	const sheet = () => (
		<UIProvider>
			<PredictionSheet
				season={2026}
				week={week}
				picks={{}}
				onOpenChange={() => {}}
				onSubmit={async () => undefined}
			/>
		</UIProvider>
	)

	games = [{ ...upcoming, spread: null }]

	const { unmount } = render(sheet())

	expect(screen.getAllByRole('button', { name: /Line pending/ })).toHaveLength(2)

	unmount()

	games = [{ ...upcoming, spread: null, state: 'postponed' }]

	render(sheet())

	expect(screen.getByRole('button', { name: /BUF/ })).toBeDisabled()

	expect(screen.queryByRole('button', { name: /Line pending/ })).toBeNull()
})
