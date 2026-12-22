import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Listbox } from '../../../components/listbox'
import { ListboxOption } from '../../../components/listbox/listbox-option'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../components/tooltip'
import { registerLayer } from '../../../utilities/layer-stack'
import { act, frames, renderUI, screen, waitFor } from '../../helpers'
import { pause } from '../helpers/wall-clock'

/** Opens a surface on the layer stack, which sends the overlay signal. Returns its close. */
function openSurface(): () => void {
	return registerLayer({ node: () => null })
}

/**
 * A surface that opens hides an open tooltip with the overlay signal. When that
 * surface closes and the mouse is still on the trigger, the tooltip opens again
 * at once, as a hover shows it. The mouse does not move, so no hover event
 * comes. A tooltip that a tap left on a touch screen does not open again. A
 * click in the open delay of the tooltip opens the surface first, and the
 * tooltip does not open over the surface when the delay ends. A tooltip that
 * the reader dismissed with Escape stays closed. A surface that opens in the
 * surface and closes again does not open the tooltip over the outer surface.
 *
 * It runs in a real browser, because the test reads `:hover` and the hover of
 * the real floating engine, which the jsdom suites mock.
 */

type HarnessProps = { delay?: number; nested?: boolean; initialFocus?: boolean; disabled?: boolean }

function Harness({ delay = 0, nested = false, initialFocus, disabled }: HarnessProps) {
	return (
		<Popover placement="bottom">
			<Tooltip delay={delay}>
				<TooltipTrigger>
					<PopoverTrigger>
						<Button disabled={disabled}>Search</Button>
					</PopoverTrigger>
				</TooltipTrigger>
				<TooltipContent>Search the document</TooltipContent>
			</Tooltip>
			<PopoverContent aria-label="Search" initialFocus={initialFocus}>
				<input aria-label="Query" />
				{nested && (
					<Listbox aria-label="Scope">
						<ListboxOption value="page">Page</ListboxOption>
					</Listbox>
				)}
			</PopoverContent>
		</Popover>
	)
}

async function hoverAndOpen(props?: HarnessProps) {
	const { rerender } = renderUI(<Harness {...props} />)

	const trigger = screen.getByRole('button', { name: 'Search' })

	await userEvent.hover(trigger)

	await screen.findByRole('tooltip')

	await userEvent.click(trigger)

	await screen.findByRole('dialog')

	await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())

	return { trigger, rerender }
}

describe('a tooltip that a surface hid (real browser)', () => {
	it('opens again when the surface closes on Escape under the mouse', async () => {
		await hoverAndOpen()

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await screen.findByRole('tooltip')
	})

	it('stays closed while the outer surface is open after a nested surface closes', async () => {
		await hoverAndOpen({ nested: true })

		// The keyboard opens the Listbox, so the mouse stays on the trigger.
		const scope = screen.getByRole('combobox', { name: 'Scope' })

		while (document.activeElement !== scope) await userEvent.keyboard('{Tab}')

		await userEvent.keyboard('{ArrowDown}')

		await screen.findByRole('listbox')

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())

		await frames(4)

		expect(document.querySelector('[role="tooltip"]')).toBeNull()

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		// The last surface that hid the tooltip closed, so it opens again.
		await screen.findByRole('tooltip')
	})

	// A surface that takes the focus blurs the trigger while the tooltip is hidden.
	it.each([
		['leaves the focus on the trigger', false],
		['takes the focus', true],
	])(
		'opens again when a click on the trigger closes a surface that %s',
		async (_, initialFocus) => {
			const { trigger } = await hoverAndOpen({ initialFocus })

			// A click with no move of the mouse. The click of the test driver moves
			// the mouse to the trigger first, and the move alone shows the tooltip.
			trigger.click()

			await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

			await screen.findByRole('tooltip')

			// A second open and close under the same hover hides and restores it again.
			trigger.click()

			await screen.findByRole('dialog')

			await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())

			trigger.click()

			await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

			await screen.findByRole('tooltip')
		},
	)

	it('stays closed when the mouse left the trigger', async () => {
		await hoverAndOpen()

		await userEvent.hover(screen.getByRole('textbox', { name: 'Query' }))

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await frames(4)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})

	it('stays closed when Escape closes it with the surface that it opened over', async () => {
		const { trigger } = await hoverAndOpen()

		await userEvent.hover(screen.getByRole('textbox', { name: 'Query' }))

		await userEvent.hover(trigger)

		await screen.findByRole('tooltip')

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await frames(4)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})

	it('stays closed after Escape when it opened over the surface as its trigger turned enabled', async () => {
		// A Button that holds the focus takes no native `disabled`, so the surface
		// takes the focus.
		const { rerender } = await hoverAndOpen({ initialFocus: true })

		rerender(<Harness initialFocus disabled />)

		// The tooltip observes the `disabled` attribute, and the observer reports
		// after the task.
		await frames(2)

		rerender(<Harness initialFocus />)

		await screen.findByRole('tooltip')

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await frames(4)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})

	it('stays closed when a touch press was the last pointer on the trigger', async () => {
		const { trigger } = await hoverAndOpen()

		// A tap on the trigger after the mouse hover: the touch press is the last
		// pointer on it, and a touch browser keeps `:hover` on a tapped node.
		trigger.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true }),
		)

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await frames(4)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})

	it('does not open over the surface when a click comes in the open delay', async () => {
		renderUI(<Harness delay={50} />)

		const trigger = screen.getByRole('button', { name: 'Search' })

		await userEvent.hover(trigger)

		// A click with no move of the mouse, before the open delay ends.
		trigger.click()

		await screen.findByRole('dialog')

		// The hold starts after the hover timer, so it ends after that timer.
		await pause(50)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await screen.findByRole('tooltip')
	})

	it('keeps the open delay of a hover that starts while a surface is open', async () => {
		renderUI(
			<Tooltip delay={5000}>
				<TooltipTrigger>
					<Button>Search</Button>
				</TooltipTrigger>
				<TooltipContent>Search the document</TooltipContent>
			</Tooltip>,
		)

		const close = openSurface()

		await userEvent.hover(screen.getByRole('button', { name: 'Search' }))

		// The surface hid no tooltip, so its close opens none.
		act(() => close())

		await frames(4)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})

	it('keeps a tooltip that Escape dismissed closed when a surface closes', async () => {
		renderUI(
			<Tooltip delay={0}>
				<TooltipTrigger>
					<Button>Search</Button>
				</TooltipTrigger>
				<TooltipContent>Search the document</TooltipContent>
			</Tooltip>,
		)

		await userEvent.hover(screen.getByRole('button', { name: 'Search' }))

		await screen.findByRole('tooltip')

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())

		// A surface that opens and closes while the mouse stays on the trigger, such
		// as a dialog that a keyboard shortcut opens.
		const close = openSurface()

		act(() => close())

		await frames(2)

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})
})
