import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../../components/combobox'
import { Listbox } from '../../../components/listbox'
import { ListboxOption } from '../../../components/listbox/listbox-option'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { fireEvent, frames, present, renderUI, screen, waitFor } from '../../helpers'
import { EXIT_MOTION_CASES, expectExiting, focusedElement, gone, holdExit } from '../helpers/exit'

/**
 * The panels of Listbox and Combobox do not use `FloatingSurface`. Each renders
 * a `PopoverPanel` in its own `Portal`. The `PopoverPanel` is an `m.div`, and an
 * HTML `m` element is `inert` while it exits. Thus a closing panel holds no
 * focus and takes no press.
 *
 * The real engine and real Motion are necessary. The instant Motion mock
 * removes the panel in the commit that closes it, so no exit occurs.
 *
 * The closes go through `fireEvent`, which commits in the same task, so the
 * checks run inside the exit. A case that waits before a check holds the exit
 * ({@link holdExit}).
 */
const panelSelector = '[data-slot="popover-panel"]'

function Motion({ reduced, children }: { reduced: boolean; children: ReactNode }) {
	return <ReducedMotionContext value={createFixedStore(reduced)}>{children}</ReducedMotionContext>
}

describe('Listbox panel exit (real engine, real Motion)', () => {
	it.each(EXIT_MOTION_CASES)('is inert and holds no focus under $name', async ({ reduced }) => {
		renderUI(
			<Motion reduced={reduced}>
				<Listbox aria-label="Fruit" value="b" displayValue={(value: string) => value}>
					<ListboxOption value="a">Apple</ListboxOption>
					<ListboxOption value="b">Banana</ListboxOption>
					<ListboxOption value="c">Cherry</ListboxOption>
				</Listbox>
			</Motion>,
		)

		await userEvent.click(screen.getByRole('combobox', { name: 'Fruit' }))

		const panel = await waitFor(() =>
			present(document.querySelector<HTMLElement>(panelSelector), 'the panel'),
		)

		await waitFor(() => expect(panel).toContainElement(focusedElement()))

		fireEvent.keyDown(focusedElement(), { key: 'Escape' })

		expectExiting(panel, { options: true })

		await gone(panel)
	})

	// A reopen inside the exit reuses the panel that is still mounted, so no mount
	// moves the focus into it. The focus must still leave the trigger, or the
	// arrow keys of the open panel reach nothing.
	it.each(EXIT_MOTION_CASES)('takes the focus on a reopen under $name', async ({ reduced }) => {
		renderUI(
			<Motion reduced={reduced}>
				<Listbox aria-label="Fruit" value="b" displayValue={(value: string) => value}>
					<ListboxOption value="a">Apple</ListboxOption>
					<ListboxOption value="b">Banana</ListboxOption>
					<ListboxOption value="c">Cherry</ListboxOption>
				</Listbox>
			</Motion>,
		)

		const trigger = screen.getByRole('combobox', { name: 'Fruit' })

		await userEvent.click(trigger)

		const panel = await waitFor(() =>
			present(document.querySelector<HTMLElement>(panelSelector), 'the panel'),
		)

		await waitFor(() => expect(panel).toContainElement(focusedElement()))

		fireEvent.keyDown(focusedElement(), { key: 'Escape' })

		expectExiting(panel, { options: true })

		fireEvent.click(trigger)

		// The same panel opens again, and the focus goes to the selected option.
		expect(document.querySelector(panelSelector)).toBe(panel)

		await waitFor(() => expect(focusedElement()).toHaveAttribute('aria-selected', 'true'))

		expect(panel).toContainElement(focusedElement())
	})

	// A pick of a shorter option shrinks the trigger as it closes the panel. The
	// panel is at least as wide as the trigger. A pass of a closing panel runs no
	// size middleware, so the panel keeps its width while it animates out.
	it.each(EXIT_MOTION_CASES)(
		'keeps its width when the trigger shrinks under $name',
		async ({ reduced }) => {
			renderUI(
				<Motion reduced={reduced}>
					<div style={{ display: 'flex' }}>
						<Listbox
							aria-label="Trigger"
							defaultValue="Contextmenu"
							displayValue={(value: string) => `Trigger ${value}`}
						>
							<ListboxOption value="Contextmenu">Contextmenu</ListboxOption>
							<ListboxOption value="Hover">Hover</ListboxOption>
						</Listbox>
					</div>
				</Motion>,
			)

			const trigger = screen.getByRole('combobox', { name: 'Trigger' })

			await userEvent.click(trigger)

			const panel = await waitFor(() =>
				present(document.querySelector<HTMLElement>(panelSelector), 'the panel'),
			)

			await waitFor(() => expect(panel).toContainElement(focusedElement()))

			const { offsetWidth: triggerWidth } = trigger

			const { offsetWidth: width } = panel

			const release = holdExit(panel)

			fireEvent.click(screen.getByRole('option', { name: 'Hover' }))

			// The resize observer reports the shorter trigger.
			await frames()

			expectExiting(panel)

			expect(trigger.offsetWidth).toBeLessThan(triggerWidth)

			expect(panel.offsetWidth).toBe(width)

			release()

			await gone(panel)
		},
	)
})

describe('Combobox panel exit (real engine, real Motion)', () => {
	it.each(EXIT_MOTION_CASES)('is inert under $name', async ({ reduced }) => {
		renderUI(
			<Motion reduced={reduced}>
				<Combobox<string> displayValue={(value) => value} placeholder="Search">
					<ComboboxOption value="apple">
						<ComboboxLabel>Apple</ComboboxLabel>
					</ComboboxOption>
					<ComboboxOption value="apricot">
						<ComboboxLabel>Apricot</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</Motion>,
		)

		const input = screen.getByRole('combobox')

		await userEvent.click(input)

		await screen.findByRole('listbox')

		const panel = present(document.querySelector<HTMLElement>(panelSelector), 'the panel')

		fireEvent.keyDown(input, { key: 'Escape' })

		expectExiting(panel, { options: true })

		await gone(panel)
	})
})
