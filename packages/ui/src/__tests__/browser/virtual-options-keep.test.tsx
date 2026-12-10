import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Combobox, ComboboxLabel, ComboboxOption, ComboboxOptions } from '../../components/combobox'
import { Listbox, ListboxLabel, ListboxOption, ListboxOptions } from '../../components/listbox'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { getScroller } from '../../utilities/get-scroller'
import {
	act,
	frames,
	getSlot,
	optionByKey,
	optionKey,
	present,
	renderUI,
	screen,
	waitFor,
} from '../helpers'

/**
 * The rows that an option list keeps mounted out of view (real browser; jsdom
 * renders zero windowed rows). A scroll by the wheel or the scrollbar moves the
 * window and not the focus or the highlight. The option that holds focus stays
 * in the document, so the focus does not drop to the page (WCAG 2.4.3). The
 * option that `aria-activedescendant` names stays too, so the name resolves
 * and the highlight does not move (WCAG 4.1.2).
 */
const COUNT = 2_000

const ITEMS = Array.from({ length: COUNT }, (_, index) => ({ id: index, label: `item-${index}` }))

function LargeListbox() {
	return (
		<Listbox<number> placeholder="Pick" aria-label="Pick">
			<ListboxOptions
				items={ITEMS}
				getKey={(item) => String(item.id)}
				getTextValue={(item) => item.label}
			>
				{(item) => (
					<ListboxOption value={item.id}>
						<ListboxLabel>{item.label}</ListboxLabel>
					</ListboxOption>
				)}
			</ListboxOptions>
		</Listbox>
	)
}

function LargeCombobox() {
	return (
		<Combobox<number> displayValue={(value) => `item-${value}`} placeholder="Search">
			<ComboboxOptions items={ITEMS} getKey={(item) => String(item.id)}>
				{(item) => (
					<ComboboxOption value={item.id}>
						<ComboboxLabel>{item.label}</ComboboxLabel>
					</ComboboxOption>
				)}
			</ComboboxOptions>
		</Combobox>
	)
}

/** The scroller of the open option list. */
function listScroller(): HTMLElement {
	const list = getSlot(document, 'virtual-options')

	return present(getScroller(list.parentElement), 'scroller')
}

/** The distance of an option from the top of the option list. */
function listTop(option: Element): number {
	const list = present(option.closest('[data-slot="virtual-options"]'), 'option list')

	return option.getBoundingClientRect().top - list.getBoundingClientRect().top
}

/**
 * Scrolls the open list far past the overscan, and waits until the option
 * with `goneKey` leaves the window.
 */
async function scrollAway(goneKey: string) {
	const scroller = listScroller()

	scroller.scrollTop = scroller.scrollHeight / 2

	await waitFor(() => expect(optionByKey(goneKey)).toBeNull())

	await frames()
}

describe('VirtualOptions keeps the focused and the active option mounted (real browser)', () => {
	it('keeps the focused option of a Listbox when a scroll moves it out', async () => {
		// A run of many files can leave the page without window focus.
		vi.spyOn(document, 'hasFocus').mockReturnValue(true)

		renderUI(<LargeListbox />)

		await userEvent.click(screen.getByRole('combobox'))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe('0'))

		const focused = present(document.activeElement, 'focused option')

		const top = listTop(focused)

		await scrollAway('5')

		expect(focused.isConnected).toBe(true)

		expect(document.activeElement).toBe(focused)

		// The option stays at its true position: the spacers around it hold the
		// rows that the window does not render.
		expect(listTop(focused)).toBeCloseTo(top, 0)

		// The keys still move from the kept option.
		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe('1'))
	})

	it('keeps the active option of a Combobox when a scroll moves it out', async () => {
		renderUI(<LargeCombobox />)

		const input = screen.getByRole('combobox')

		await userEvent.click(input)

		await waitFor(() => expect(screen.getAllByRole('listbox')).toHaveLength(1))

		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')

		await waitFor(() => expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe('2'))

		await scrollAway('5')

		expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe('2')

		expect(optionByKey('2')).toHaveAttribute('data-active')

		// The highlight moves on from the kept option.
		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => {
			expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe('3')

			expect(optionByKey('3')).toHaveAttribute('data-active')
		})
	})

	// The window keeps an option only while it is active. A highlight that
	// moves on lets the kept option go.
	it('lets the kept option go when the highlight moves on', async () => {
		renderUI(<LargeCombobox />)

		const input = screen.getByRole('combobox')

		await userEvent.click(input)

		await waitFor(() => expect(screen.getAllByRole('listbox')).toHaveLength(1))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe('0'))

		await scrollAway('5')

		expect(optionByKey('0')).not.toBeNull()

		// ArrowUp from the first option wraps to the last one.
		await userEvent.keyboard('{ArrowUp}')

		await waitFor(() =>
			expect(optionKey(input.getAttribute('aria-activedescendant'))).toBe(String(COUNT - 1)),
		)

		await waitFor(() => expect(optionByKey('0')).toBeNull())
	})

	// The two tiers render the rows in the same keyed wrappers, so a filter that
	// moves the count across the threshold keeps the focused option and its focus.
	it('keeps the focused option of a Listbox when the count crosses the threshold', async () => {
		vi.spyOn(document, 'hasFocus').mockReturnValue(true)

		let grow = () => {}

		function GrowingListbox() {
			const [count, setCount] = useState(WINDOW_ABOVE)

			grow = () => setCount(WINDOW_ABOVE + 1)

			return (
				<Listbox<number> placeholder="Pick" aria-label="Pick">
					<ListboxOptions
						items={ITEMS.slice(0, count)}
						getKey={(item) => String(item.id)}
						getTextValue={(item) => item.label}
					>
						{(item) => (
							<ListboxOption value={item.id}>
								<ListboxLabel>{item.label}</ListboxLabel>
							</ListboxOption>
						)}
					</ListboxOptions>
				</Listbox>
			)
		}

		renderUI(<GrowingListbox />)

		await userEvent.click(screen.getByRole('combobox'))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe('0'))

		const focused = present(document.activeElement, 'focused option')

		await act(() => grow())

		expect(screen.getAllByRole('option')[0]).toHaveAttribute(
			'aria-setsize',
			String(WINDOW_ABOVE + 1),
		)

		expect(focused.isConnected).toBe(true)

		expect(document.activeElement).toBe(focused)
	})
})
