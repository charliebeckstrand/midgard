import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { CommandPalette, CommandPaletteItem } from '../../../components/command-palette'
import { useCommandPaletteQuery } from '../../../components/command-palette/use-command-palette-query'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A closed palette stays on screen for its exit, and `AnimatePresence` keeps
 * its subtree. A reopen during the exit keeps the same input and rows. The
 * palette opens with no highlight, so the reopen must not keep the highlight
 * of the last session.
 *
 * Real Motion is necessary: the instant mock removes the node in the commit
 * that closes it, so no exit occurs.
 */
function FilteredItems() {
	const { deferredQuery } = useCommandPaletteQuery()

	return ['Alpha', 'Beta', 'Gamma']
		.filter((label) => label.toLowerCase().includes(deferredQuery.toLowerCase()))
		.map((label) => <CommandPaletteItem key={label}>{label}</CommandPaletteItem>)
}

const palette = (open: boolean) => (
	<CommandPalette open={open} onOpenChange={() => {}}>
		<FilteredItems />
	</CommandPalette>
)

/** A palette whose owner holds the query "be" across a close. */
const heldPalette = (open: boolean) => (
	<CommandPalette open={open} onOpenChange={() => {}} query="be" onQueryChange={() => {}}>
		<FilteredItems />
	</CommandPalette>
)

describe('CommandPalette reopen during the exit (real Motion)', () => {
	it('opens with no highlight', async () => {
		const { rerender } = renderUI(palette(true))

		const input = await waitFor(() => {
			const element = screen.getByRole('combobox')

			expect(element).toHaveFocus()

			return element
		})

		await userEvent.type(input, 'be')

		await waitFor(() => expect(input).toHaveAttribute('aria-activedescendant'))

		rerender(palette(false))

		rerender(palette(true))

		// The reopen keeps the input of the exit.
		expect(screen.getByRole('combobox')).toBe(input)

		await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(document.querySelector('[data-slot="command-palette-item"][data-active]')).toBeNull()
	})

	// A held query opens on the top result of its rows, as it does after the exit.
	it('highlights the top row of a held query', async () => {
		const { rerender } = renderUI(heldPalette(true))

		const input = await waitFor(() => {
			const element = screen.getByRole('combobox')

			expect(element).toHaveFocus()

			return element
		})

		const top = await waitFor(() => {
			const row = screen.getByRole('option', { name: 'Beta' })

			expect(input).toHaveActiveDescendant(row)

			return row
		})

		rerender(heldPalette(false))

		rerender(heldPalette(true))

		expect(screen.getByRole('combobox')).toBe(input)

		await waitFor(() => expect(input).toHaveActiveDescendant(top))

		expect(top).toHaveAttribute('data-active')
	})
})
