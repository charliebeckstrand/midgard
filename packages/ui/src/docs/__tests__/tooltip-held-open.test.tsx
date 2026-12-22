import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import HeldOpen from '../pages/components/tooltip/held-open.tsx'

describe('the Held open example of Tooltip', () => {
	it('holds the tooltip open while the input has the focus', async () => {
		render(<HeldOpen />)

		const input = screen.getByRole('textbox', { name: 'Workspace name' })

		fireEvent.focus(input)

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Use 3 to 20 letters.')

		// The tooltip describes the input that opens it.
		expect(input).toHaveAccessibleDescription('Use 3 to 20 letters.')

		// The pointer leaves, and the focus still holds the tooltip.
		fireEvent.pointerLeave(input)

		expect(screen.getByRole('tooltip')).toBeInTheDocument()

		fireEvent.blur(input)

		await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
	})
})
