import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Input } from '../../../components/input'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A Popover with `initialFocus` gives the focus to its panel at the open. A field
 * in the panel with `autoFocus` takes the focus in the commit, before that
 * effect, and keeps it, as in an overlay (`useInitialFocus`).
 */
describe('PopoverContent initialFocus (real engine)', () => {
	it('keeps the focus of a field with autoFocus in the panel', async () => {
		renderUI(
			<Popover>
				<PopoverTrigger>
					<Button>Find</Button>
				</PopoverTrigger>
				<PopoverContent initialFocus aria-label="Find">
					<Input aria-label="Query" autoFocus />
				</PopoverContent>
			</Popover>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Find' }))

		const field = await screen.findByRole('textbox', { name: 'Query' })

		await waitFor(() => expect(field).toHaveFocus())

		// The effect that gives the panel the focus has run, and the field keeps it.
		await new Promise((resolve) => requestAnimationFrame(resolve))

		expect(field).toHaveFocus()
	})

	it('focuses the panel when no control in it has autoFocus', async () => {
		renderUI(
			<Popover>
				<PopoverTrigger>
					<Button>Find</Button>
				</PopoverTrigger>
				<PopoverContent initialFocus aria-label="Find">
					<Input aria-label="Query" />
				</PopoverContent>
			</Popover>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Find' }))

		const panel = await screen.findByRole('dialog', { name: 'Find' })

		await waitFor(() => expect(panel).toHaveFocus())
	})
})
