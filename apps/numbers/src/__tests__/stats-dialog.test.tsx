// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Mode, ModeStats, NumbersStats } from '../api/stats-api'
import { StatsDialog } from '../components/stats-dialog/stats-dialog'

const { useStats } = vi.hoisted(() => ({
	useStats: vi.fn<() => { data: NumbersStats | undefined; isError: boolean }>(),
}))

vi.mock('../queries/stats-queries', () => ({ useStats }))

/** The stats of a mode with `played` runs and the share of wins `winRate`. */
const modeStats = (played: number, winRate: number | null): ModeStats => ({
	played,
	wins: 0,
	best: played ? 12 : null,
	average: played ? 9 : null,
	scores: Array.from({ length: 21 }, () => 0),
	winRate,
})

/** The tile with the label `label`, or null. */
const tile = (label: string) => screen.queryByText(label)?.parentElement ?? null

/** Renders the open dialog for a user, verified by default, on a page of `mode`. */
function renderDialog(verified = true, mode: Mode = 'solo') {
	return render(
		<UIProvider>
			<StatsDialog
				open
				onOpenChange={() => {}}
				user={{ id: 'user-1', is_verified: verified } as User}
				mode={mode}
			/>
		</UIProvider>,
	)
}

afterEach(() => {
	cleanup()

	vi.resetAllMocks()
})

describe('StatsDialog', () => {
	it('asks a reader with no verified email for the verification, with a button that sends the link', () => {
		renderDialog(false)

		expect(
			screen.getByText('Verify your email to keep the stats of your runs.'),
		).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Send link' })).toBeInTheDocument()

		expect(useStats).not.toHaveBeenCalled()
	})

	it('has one Close, the X in its header', () => {
		renderDialog(false)

		const close = screen.getByRole('button', { name: 'Close' })

		expect(close.closest('[data-slot="dialog-header"]')).not.toBeNull()

		expect(document.querySelector('[data-slot="dialog-footer"]')).toBeNull()
	})

	it('shows Win % on Vs CPU only, as a whole percent', async () => {
		useStats.mockReturnValue({
			data: { solo: modeStats(4, null), vsCpu: modeStats(9, 4 / 9) },
			isError: false,
		})

		renderDialog()

		expect(tile('Played')?.textContent).toContain('4')

		expect(tile('Win %')).toBeNull()

		fireEvent.click(screen.getByRole('tab', { name: 'Vs CPU' }))

		expect((await screen.findByText('Win %')).parentElement?.textContent).toContain('44%')
	})

	it('keeps the tiles of Vs CPU in two pairs, so a narrow dialog shows two rows of two', () => {
		useStats.mockReturnValue({
			data: { solo: modeStats(4, null), vsCpu: modeStats(9, 4 / 9) },
			isError: false,
		})

		renderDialog(true, 'vsCpu')

		const first = tile('Played')?.parentElement

		const second = tile('Average')?.parentElement

		expect(first).toBe(tile('Best')?.parentElement)

		expect(second).toBe(tile('Win %')?.parentElement)

		expect(second).not.toBe(first)

		expect(first?.parentElement).toBe(second?.parentElement)

		expect(first?.parentElement).toHaveClass('flex-wrap')

		// Each pair fills the rest of its line, and its two tiles have equal widths.
		expect(first).toHaveClass('flex-auto')

		expect(tile('Played')).toHaveClass('flex-1')
	})

	it('gives a value that loads the width of a value, so the tiles wrap as they do with the values', () => {
		useStats.mockReturnValue({ data: undefined, isError: false })

		renderDialog(true, 'vsCpu')

		expect(tile('Played')?.lastElementChild).toHaveClass('w-14')
	})

	it.each([
		[999, '999'],
		[1000, '1K'],
		[1234, '1.2K'],
		[12_345, '12.3K'],
	])('shows %d runs played as %s', (played, text) => {
		useStats.mockReturnValue({
			data: { solo: modeStats(played, null), vsCpu: modeStats(0, null) },
			isError: false,
		})

		renderDialog()

		expect(tile('Played')?.textContent).toBe(`Played${text}`)
	})

	it.each([
		['solo', 'Standard'],
		['vsCpu', 'Vs CPU'],
	] as const)('opens on the tab of the mode of the page (%s)', (mode, name) => {
		useStats.mockReturnValue({
			data: { solo: modeStats(4, null), vsCpu: modeStats(9, 4 / 9) },
			isError: false,
		})

		renderDialog(true, mode)

		expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
	})

	it('shows a dash for Win % before the first run with an outcome', async () => {
		useStats.mockReturnValue({
			data: { solo: modeStats(0, null), vsCpu: modeStats(3, null) },
			isError: false,
		})

		renderDialog()

		fireEvent.click(screen.getByRole('tab', { name: 'Vs CPU' }))

		expect((await screen.findByText('Win %')).parentElement?.textContent).toContain('–')
	})
})
