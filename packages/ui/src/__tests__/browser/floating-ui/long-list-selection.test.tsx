import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
} from '../../../components/combobox'
import { Listbox, ListboxLabel, ListboxOption, ListboxOptions } from '../../../components/listbox'
import { getScroller } from '../../../utilities/get-scroller'
import {
	frames,
	getSlot,
	optionByKey,
	optionKey,
	present,
	renderUI,
	screen,
	waitFor,
} from '../../helpers'

/**
 * A long option list opens at its selection (real browser; jsdom measures no
 * rows, so it has no window). A list past the window threshold renders only the
 * options in view. The option that `isSelected` names must be there from the
 * first commit, as in a short list, for the open to scroll to it.
 */
const ITEMS = Array.from({ length: 2_000 }, (_, index) => ({ id: index, label: `item-${index}` }))

const SELECTED = 1_500

// The list places a row that has not measured by an estimate of 36 px. The rows
// of a dense list are lower, and the rows of a touch screen are taller.
const ROW_HEIGHTS = [28, 36, 44]

const isSelected = (item: { id: number }) => item.id === SELECTED

function LongListbox({ height }: { height: number }) {
	return (
		<Listbox<number> defaultValue={SELECTED} aria-label="Pick" displayValue={String}>
			<ListboxOptions
				items={ITEMS}
				getKey={(item) => String(item.id)}
				getTextValue={(item) => item.label}
				isSelected={isSelected}
			>
				{(item) => (
					<ListboxOption value={item.id} style={{ height, minHeight: 0 }}>
						<ListboxLabel>{item.label}</ListboxLabel>
					</ListboxOption>
				)}
			</ListboxOptions>
		</Listbox>
	)
}

function LongCombobox({
	height,
	selected = SELECTED,
}: {
	height: number
	selected?: number | null
}) {
	return (
		<Combobox<number> defaultValue={selected ?? undefined} aria-label="Pick" displayValue={String}>
			<ComboboxOptions
				items={ITEMS}
				getKey={(item) => String(item.id)}
				isSelected={(item) => item.id === selected}
			>
				{(item) => (
					<ComboboxOption value={item.id} style={{ height, minHeight: 0 }}>
						<ComboboxLabel>{item.label}</ComboboxLabel>
					</ComboboxOption>
				)}
			</ComboboxOptions>
		</Combobox>
	)
}

/** Expects the full selected option in the part of the list that the reader sees. */
function expectSelectedInView() {
	const option = present(optionByKey(String(SELECTED)), 'selected option').getBoundingClientRect()

	const scroller = present(
		getScroller(getSlot(document, 'virtual-options').parentElement),
		'scroller',
	).getBoundingClientRect()

	expect(option.top).toBeGreaterThanOrEqual(scroller.top - 0.5)

	expect(option.bottom).toBeLessThanOrEqual(scroller.bottom + 0.5)

	// The option sits at the bottom edge, the nearest one from the top of the list.
	expect(scroller.bottom - option.bottom).toBeLessThan(option.height)

	// The rows around it render, so the window followed the scroll.
	expect(optionByKey(String(SELECTED - 1))).not.toBeNull()
}

/** Opens the menu with a press, closes it, and opens it again with ArrowDown. Gives the input. */
async function openByArrowKey() {
	const input = screen.getByRole('combobox')

	await userEvent.click(input)

	await userEvent.keyboard('{Escape}')

	await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

	await userEvent.keyboard('{ArrowDown}')

	return input
}

describe('A long option list opens at its selection (real browser)', () => {
	it.each(ROW_HEIGHTS)(
		'focuses the selected option of a Listbox with rows of %i px',
		async (height) => {
			// A run of many files can leave the page without window focus.
			vi.spyOn(document, 'hasFocus').mockReturnValue(true)

			renderUI(<LongListbox height={height} />)

			await userEvent.click(screen.getByRole('combobox'))

			await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(SELECTED)))

			await waitFor(expectSelectedInView)

			await frames()

			expectSelectedInView()

			await userEvent.keyboard('{ArrowUp}')

			await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(SELECTED - 1)))
		},
	)

	it.each(ROW_HEIGHTS)(
		'shows the selected option of a Combobox with rows of %i px',
		async (height) => {
			renderUI(<LongCombobox height={height} />)

			const input = screen.getByRole('combobox')

			await userEvent.click(input)

			await waitFor(expectSelectedInView)

			await frames()

			expectSelectedInView()

			// A press leaves the highlight empty, as in a short list.
			expect(input).not.toHaveAttribute('aria-activedescendant')
		},
	)

	it('keeps the selected option in the document when a scroll moves it out', async () => {
		renderUI(<LongCombobox height={36} />)

		await userEvent.click(screen.getByRole('combobox'))

		await waitFor(expectSelectedInView)

		const option = optionByKey(String(SELECTED))

		present(getScroller(getSlot(document, 'virtual-options').parentElement), 'scroller').scrollTop =
			0

		await waitFor(() => expect(optionByKey('0')).not.toBeNull())

		await waitFor(() => expect(optionByKey(String(SELECTED - 1))).toBeNull())

		expect(optionByKey(String(SELECTED))).toBe(option)
	})

	it('puts the highlight of a Combobox on the selection at an arrow-key open', async () => {
		renderUI(<LongCombobox height={36} />)

		const input = await openByArrowKey()

		await waitFor(() =>
			expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe(String(SELECTED)),
		)

		await waitFor(expectSelectedInView)

		expect(optionByKey(String(SELECTED))).toHaveAttribute('data-active')
	})

	it('leaves the highlight empty at an arrow-key open with nothing selected', async () => {
		renderUI(<LongCombobox height={36} selected={null} />)

		const input = await openByArrowKey()

		await waitFor(() => expect(optionByKey('0')).not.toBeNull())

		await frames()

		expect(input).not.toHaveAttribute('aria-activedescendant')

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe('0'))
	})

	it('keeps a multiple Combobox at its selection at an arrow-key open', async () => {
		renderUI(
			<Combobox<number> multiple defaultValue={[SELECTED]} aria-label="Pick">
				<ComboboxOptions items={ITEMS} getKey={(item) => String(item.id)} isSelected={isSelected}>
					{(item) => (
						<ComboboxOption value={item.id}>
							<ComboboxLabel>{item.label}</ComboboxLabel>
						</ComboboxOption>
					)}
				</ComboboxOptions>
			</Combobox>,
		)

		const input = await openByArrowKey()

		await waitFor(expectSelectedInView)

		await frames()

		expectSelectedInView()

		expect(input).not.toHaveAttribute('aria-activedescendant')
	})
})
