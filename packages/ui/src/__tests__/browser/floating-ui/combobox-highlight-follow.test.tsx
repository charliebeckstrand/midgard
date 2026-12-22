import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Combobox, ComboboxOption, ComboboxOptions } from '../../../components/combobox'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteItems,
} from '../../../components/command-palette'
import { renderUI, screen, waitFor } from '../../helpers'

const buildKeys = (count: number) => Array.from({ length: count }, (_, index) => `Row ${index}`)

/** The rows, and a button that puts `added` rows above them while the list is open. */
function useGrowingRows(count: number, added: number) {
	const [grown, setGrown] = useState(false)

	const rows = buildKeys(count)

	return {
		rows: grown ? [...buildKeys(added).map((key) => `New ${key}`), ...rows] : rows,
		grow: () => setGrown(true),
	}
}

/** A combobox of a long list that a live data source adds rows to. */
function ComboboxProbe({ count, added }: { count: number; added: number }) {
	const { rows, grow } = useGrowingRows(count, added)

	const [value, setValue] = useState<string | undefined>()

	return (
		<>
			<button type="button" data-testid="grow" onClick={grow}>
				Grow
			</button>
			<output data-testid="value">{value}</output>
			<Combobox<string>
				aria-label="Row"
				value={value}
				onValueChange={(next) => setValue(next as string)}
				displayValue={(row) => row}
			>
				<ComboboxOptions items={rows} getKey={(row) => row}>
					{(row) => <ComboboxOption value={row}>{row}</ComboboxOption>}
				</ComboboxOptions>
			</Combobox>
		</>
	)
}

/** The same list in a command palette. */
function PaletteProbe({ onRun }: { onRun: (row: string) => void }) {
	const { rows, grow } = useGrowingRows(150, 1)

	return (
		<CommandPalette open onOpenChange={() => {}}>
			<button type="button" data-testid="grow" onClick={grow}>
				Grow
			</button>
			<CommandPaletteItems items={rows} getKey={(row) => row}>
				{(row) => <CommandPaletteItem onClick={() => onRun(row)}>{row}</CommandPaletteItem>}
			</CommandPaletteItems>
		</CommandPalette>
	)
}

/** The text of each row that carries the highlight. */
const readHighlight = () =>
	Array.from(document.querySelectorAll('[data-active]'), (row) => row.textContent)

/** Adds the rows with a script click, so the focus stays in the field. */
const growRows = () => screen.getByTestId<HTMLElement>('grow').click()

describe('virtual highlight over rows that move (real browser)', () => {
	it.each([
		{ title: 'above a windowed list', count: 150, added: 1 },
		{ title: 'that take the list past its windowing threshold', count: 90, added: 30 },
	])('keeps the highlight on its row for new rows $title', async ({ count, added }) => {
		renderUI(<ComboboxProbe count={count} added={added} />)

		await userEvent.click(screen.getByRole('combobox'))

		await waitFor(() => expect(screen.getByText('Row 0')).toBeInTheDocument())

		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')

		await waitFor(() => expect(readHighlight()).toEqual(['Row 2']))

		growRows()

		await waitFor(() => expect(screen.getByRole('listbox')).toHaveTextContent('New Row 0'))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(readHighlight()).toEqual(['Row 3']))

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent(/^Row 3$/))
	})

	it('runs the highlighted row of a command palette after a row mounts above it', async () => {
		const runs: string[] = []

		renderUI(<PaletteProbe onRun={(row) => runs.push(row)} />)

		await waitFor(() => expect(screen.getByText('Row 0')).toBeInTheDocument())

		await waitFor(() => expect(screen.getByRole('combobox')).toHaveFocus())

		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')

		await waitFor(() => expect(readHighlight()).toEqual(['Row 2']))

		growRows()

		await waitFor(() => expect(screen.getByRole('listbox')).toHaveTextContent('New Row 0'))

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(runs).toEqual(['Row 2']))
	})
})
