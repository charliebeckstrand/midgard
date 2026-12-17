import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Listbox, ListboxLabel, ListboxOption, ListboxOptions } from '../../../components/listbox'
import { pageRows } from '../../../utilities/keyboard-navigation'
import { fireEvent, optionByKey, optionKey, renderUI, screen, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

/**
 * Listbox with `ListboxOptions` (real browser). The arrow
 * keys and type-ahead reach an option outside the rendered window, as they do
 * in Combobox and CommandPalette. The `PopoverPanel` of the Listbox takes the
 * item source and moves real focus to the target row when it mounts.
 */
const COUNT = 5_000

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

describe('Listbox + ListboxOptions: keys reach options outside the window', () => {
	it('End reaches the last of 5,000 options', async () => {
		renderUI(<LargeListbox />)

		await userEvent.click(screen.getByRole('combobox'))

		await waitFor(() => expect(screen.getAllByRole('listbox')).toHaveLength(1))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('option'))

		expect(optionByKey(String(COUNT - 1))).toBeNull()

		await userEvent.keyboard('{End}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(COUNT - 1)), {
			timeout: budget(1500),
		})
	})

	it('End on the closed trigger reaches the last of 5,000 options', async () => {
		renderUI(<LargeListbox />)

		screen.getByRole('combobox').focus()

		await userEvent.keyboard('{End}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(COUNT - 1)), {
			timeout: budget(1500),
		})
	})

	// A page is the options that fit in the panel, less one, so the option that
	// had the focus stays in view.
	it('PageDown and PageUp move one page of options', async () => {
		renderUI(<LargeListbox />)

		await userEvent.click(screen.getByRole('combobox'))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe('0'))

		const panel = document.querySelector<HTMLElement>('[data-slot="popover-panel"]')

		const row = document.activeElement as HTMLElement

		const page = pageRows(panel?.clientHeight ?? 0, row.offsetHeight, 0)

		// The panel scrolls, so one page is more than one option and less than all.
		expect(page).toBeGreaterThan(1)

		await userEvent.keyboard('{PageDown}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(page)))

		await userEvent.keyboard('{PageDown}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(2 * page)))

		await userEvent.keyboard('{PageUp}')

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe(String(page)))
	})

	it('type-ahead reaches an option outside the window', async () => {
		renderUI(<LargeListbox />)

		await userEvent.click(screen.getByRole('combobox'))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('option'))

		expect(optionByKey('499')).toBeNull()

		// The type-ahead buffer resets after 500 ms with no key. Under load, one real
		// key press can take longer than that, and the query then starts again in the
		// middle. The keys go out in one task, so no timer can run between two of them.
		for (const key of 'item-499') {
			fireEvent.keyDown(document.activeElement ?? document.body, { key })
		}

		await waitFor(() => expect(optionKey(document.activeElement?.id)).toBe('499'), {
			timeout: budget(1500),
		})
	})
})
