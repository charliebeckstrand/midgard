import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { ColorPicker } from '../../../components/color'
import { DatePicker } from '../../../components/date-picker'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { fireEvent, renderUI, screen, waitFor } from '../../helpers'
import { expectExiting, focusedElement, gone } from '../helpers/exit'

/**
 * A floating surface with a focus manager seals the page only while it is
 * open, as an `Overlay` does (`overlay-exit-seal.test.tsx`). A closed surface
 * stays on screen for its exit, and it is `inert` for that time. The focus goes
 * back to the trigger at the close. If the page stays `aria-hidden` too, the
 * focused trigger is in a hidden subtree until the exit completes. A
 * `'tab-order'` surface must not keep its Tab guards through the exit.
 *
 * The real engine and real Motion are necessary. The mocked engine has no
 * focus manager, so nothing marks the page. The instant Motion mock removes
 * the surface in the commit that closes it, so no exit occurs.
 *
 * The close goes through `fireEvent`, which commits in the same task, so the
 * checks run inside the exit.
 */
const sealed = (element: Element) => element.closest('[aria-hidden="true"], [inert]') !== null

const guards = () => document.querySelectorAll('[data-floating-ui-focus-guard]')

/** The surface of the open panel. */
const surface = () =>
	waitFor(() => {
		const node = document.querySelector<HTMLElement>('[data-slot="floating-surface"][data-open]')

		expect(node).not.toBeNull()

		return node as HTMLElement
	})

/** Closes the surface with Escape on the focused element in it. */
function pressEscape(panel: HTMLElement) {
	const focused = focusedElement()

	expect(panel).toContainElement(focused)

	fireEvent.keyDown(focused, { key: 'Escape' })
}

describe('FloatingSurface exit seal (real engine, real Motion)', () => {
	it.each<[string, ReactElement, string]>([
		['DatePicker', <DatePicker key="date" aria-label="Due date" />, 'combobox'],
		['ColorPicker', <ColorPicker key="color" defaultValue="#3b82f6" />, 'combobox'],
		[
			'modal Popover',
			<Popover key="popover">
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details" modal initialFocus>
					<button type="button">Inside</button>
				</PopoverContent>
			</Popover>,
			'button',
		],
	])(
		'gives the page back to assistive technology at the close of a %s',
		async (_name, ui, role) => {
			renderUI(ui)

			const trigger = screen.getByRole(role)

			await userEvent.click(trigger)

			const panel = await surface()

			await waitFor(() => expect(sealed(trigger)).toBe(true))

			await waitFor(() => expect(panel).toContainElement(focusedElement()))

			pressEscape(panel)

			// The surface is in its exit, and only the surface is sealed.
			expectExiting(panel)

			expect(sealed(trigger)).toBe(false)

			await gone(panel)

			expect(trigger).toHaveFocus()
		},
	)

	it('drops the Tab guards of a tab-order Popover at the close', async () => {
		renderUI(
			<Popover>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details" initialFocus>
					<button type="button">Inside</button>
				</PopoverContent>
			</Popover>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		await userEvent.click(trigger)

		const panel = await surface()

		await waitFor(() => expect(guards().length).toBeGreaterThan(0))

		await waitFor(() => expect(panel).toContainElement(focusedElement()))

		pressEscape(panel)

		expectExiting(panel)

		expect(guards()).toHaveLength(0)

		await gone(panel)

		expect(trigger).toHaveFocus()
	})
})
