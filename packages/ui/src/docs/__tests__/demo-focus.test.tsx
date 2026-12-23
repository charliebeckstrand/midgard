import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect } from 'vitest'
import { it } from '../../__tests__/helpers/fake-clock'
import { stubAnimate } from '../../__tests__/helpers/stub-animate.ts'
import AlertControlled from '../pages/components/alert/controlled.tsx'
import BadgeRemovable from '../pages/components/badge/removable.tsx'
import BannerControlled from '../pages/components/banner/controlled.tsx'
import DrawerFitContent from '../pages/components/drawer/fit-content.tsx'
import HoldButtonDestructive from '../pages/components/hold-button/destructive.tsx'
import PaginationPlayground from '../pages/components/pagination/playground.tsx'
import StepperWithContentPanels from '../pages/components/stepper/with-content-panels.tsx'
import TextareaWithActions from '../pages/components/textarea/with-actions.tsx'
import DashboardBuildAndSave from '../pages/modules/dashboard/build-and-save.tsx'
import { markHosts } from '../pages/primitives/mark/components.tsx'
import { ExamplePage } from './helpers/example-page.tsx'

// An example that removes, replaces, or disables the control that has the focus
// gives the focus to another control. Otherwise the focus falls to the body, and
// a keyboard user loses their place (WCAG 2.4.3).

/** Focuses a button and clicks it, as a keyboard user does. */
function press(button: HTMLElement) {
	button.focus()

	fireEvent.click(button)
}

describe('demo focus', () => {
	// The frame gives Reset, and the example holds no focus code. The close
	// removes the close button, so the frame gives the focus to Reset. Reset puts
	// the example back in its first state and hides, so the focus goes back to
	// the close button.
	it.each([
		['alert', AlertControlled],
		['banner', BannerControlled],
	])('moves the focus between the close button and Reset of the %s example', async (name, Demo) => {
		render(<ExamplePage of={Demo} files={[`components/${name}/controlled.tsx`]} remount="reset" />)

		// Reset shows only after the example changes its state.
		expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()

		press(screen.getByRole('button', { name: 'Close' }))

		const reset = await screen.findByRole('button', { name: 'Reset' })

		await waitFor(() => expect(document.activeElement).toBe(reset))

		press(reset)

		// The example is back in its first state, so Reset hides. The focus goes to
		// the first control of the example.
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))

		expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
	})

	it('moves the focus between a question and Back in the Drawer example', async () => {
		render(<DrawerFitContent />)

		press(screen.getByRole('button', { name: 'Help' }))

		const question = 'Where do deleted files go?'

		press(await screen.findByRole('button', { name: question }))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Back' }))

		press(screen.getByRole('button', { name: 'Back' }))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: question }))
	})

	it('moves the focus between the hold button and Reset', async ({ clock }) => {
		// The hold button runs no animation under the fake clock (`hold-button.test.tsx`).
		stubAnimate()

		render(
			<ExamplePage
				of={HoldButtonDestructive}
				files={['components/hold-button/destructive.tsx']}
				remount="reset"
			/>,
		)

		const hold = screen.getByRole('button', { name: 'Hold to delete' })

		hold.focus()

		fireEvent.keyDown(hold, { key: 'Enter' })

		await clock.advance(1100)

		const reset = screen.getByRole('button', { name: 'Reset' })

		expect(document.activeElement).toBe(reset)

		press(reset)

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hold to delete' }))

		expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
	})

	// The example moves the focus to the next chip, or else to the chip before.
	// The last removal leaves no chip, so the frame gives the focus to Reset.
	it('moves the focus between the chips and Reset of the Removable example', async () => {
		render(
			<ExamplePage
				of={BadgeRemovable}
				files={['components/badge/removable.tsx']}
				remount="reset"
			/>,
		)

		// A focus of the remove button sets state in the chip, so each press goes in `act`.
		act(() => press(screen.getByRole('button', { name: 'Remove Research' })))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Testing' }))

		act(() => press(screen.getByRole('button', { name: 'Remove Writing' })))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Testing' }))

		act(() => press(screen.getByRole('button', { name: 'Remove Testing' })))

		act(() => press(screen.getByRole('button', { name: 'Remove Design' })))

		const reset = await screen.findByRole('button', { name: 'Reset' })

		await waitFor(() => expect(document.activeElement).toBe(reset))

		press(reset)

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Design' }))

		expect(screen.getAllByRole('listitem')).toHaveLength(4)
	})

	const MarkPagination =
		markHosts.find(({ name }) => name === 'Pagination')?.component ?? (() => null)

	it.each([
		['Pagination playground', PaginationPlayground, 10],
		['Mark Pagination', MarkPagination, 5],
	])(
		'moves the focus to the current page at the first and the last page of the %s example',
		(_, Demo, pages) => {
			render(<Demo />)

			const next = screen.getByRole('button', { name: 'Next page' })

			for (let page = 1; page < pages; page++) press(next)

			expect(document.activeElement).toBe(screen.getByRole('button', { current: 'page' }))

			expect(document.activeElement?.textContent).toBe(String(pages))

			const previous = screen.getByRole('button', { name: 'Previous page' })

			for (let page = pages; page > 1; page--) press(previous)

			expect(document.activeElement).toBe(screen.getByRole('button', { current: 'page' }))

			expect(document.activeElement?.textContent).toBe('1')
		},
	)

	it('moves the focus between Back and Next at the ends of the Stepper example', () => {
		render(<StepperWithContentPanels />)

		const back = screen.getByRole('button', { name: 'Back' })

		const next = screen.getByRole('button', { name: 'Next' })

		while (!next.hasAttribute('disabled')) press(next)

		expect(document.activeElement).toBe(back)

		while (!back.hasAttribute('disabled')) press(back)

		expect(document.activeElement).toBe(next)
	})

	it('moves the focus to the message when Send empties it', () => {
		render(<TextareaWithActions />)

		const message = screen.getByRole('textbox', { name: 'Message' })

		fireEvent.change(message, { target: { value: 'Hello' } })

		press(screen.getByRole('button', { name: 'Send' }))

		expect(document.activeElement).toBe(message)
	})

	it('keeps the focus on Reset when it puts the Dashboard board back', async () => {
		// A saved board of another template, which the example loads after its mount.
		// The setup clears the storage after each case.
		localStorage.setItem(
			'midgard-docs:dashboard-board',
			JSON.stringify({ template: 'blank', spec: { tiles: [], layout: [] } }),
		)

		render(<DashboardBuildAndSave />)

		const reset = screen.getByRole('button', { name: 'Reset' })

		await waitFor(() => expect(reset).toBeEnabled())

		press(reset)

		// The board is the first template again. Reset stays, disabled, and keeps the focus.
		await waitFor(() => expect(reset).toHaveAttribute('aria-disabled', 'true'))

		expect(document.activeElement).toBe(reset)
	})
})
