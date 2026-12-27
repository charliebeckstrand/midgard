import { describe, expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Listbox, ListboxOption } from '../../../components/listbox'
import { renderUI, screen, waitFor } from '../../helpers'
import { nextPaint } from '../../helpers/frames'

/**
 * A key that opens a closed Listbox, on a page that scrolls. Home, End, and a
 * printable key go on to the panel, and the panel moves the focus to an option.
 * The browser scrolls the page to show the element that takes the focus. The
 * key must thus wait for the position of the panel. In a panel with no position
 * yet, the scroll took the trigger out of view, the panel hid, and the focus
 * went to `<body>`. The trigger is in the middle of a tall page, so an option at
 * the start of the page is out of view.
 *
 * Rides the real floating engine, which places the panel after its
 * mount. Runs in Firefox and WebKit too, because each engine has its own scroll
 * for a focus.
 */
describe('Listbox that a key opens on a page that scrolls (real browser)', () => {
	it.each([
		['{Home}', 'Apple'],
		['{End}', 'Cherry'],
		['c', 'Cherry'],
	])('keeps the page still and the focus in the panel on %s', async (key, label) => {
		onTestFinished(() => window.scrollTo(0, 0))

		renderUI(
			<>
				<div style={{ height: 3000 }} />
				<Listbox aria-label="pick" defaultValue="banana">
					<ListboxOption value="apple">Apple</ListboxOption>
					<ListboxOption value="banana">Banana</ListboxOption>
					<ListboxOption value="cherry">Cherry</ListboxOption>
				</Listbox>
				<div style={{ height: 3000 }} />
			</>,
		)

		const trigger = screen.getByRole('combobox', { name: 'pick' })

		trigger.scrollIntoView({ block: 'center' })

		trigger.focus()

		const { scrollY } = window

		await userEvent.keyboard(key)

		await waitFor(() => expect(document.activeElement).toHaveTextContent(label))

		// A scroll of the page hides the panel in the next position pass.
		await nextPaint()

		expect(window.scrollY).toBe(scrollY)

		expect(trigger).toBeExpanded()

		expect(screen.getByRole('option', { name: label })).toHaveFocus()
	})
})
