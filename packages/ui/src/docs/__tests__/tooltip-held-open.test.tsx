import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import HeldOpen from '../pages/components/tooltip/held-open.tsx'

describe('the Held open example of Tooltip', () => {
	it('holds the tooltip open while the input has the focus', async () => {
		render(<HeldOpen />)

		const input = screen.getByRole('textbox', { name: 'Workspace name' })

		fireEvent.focus(input)

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Use 3 to 20 letters.')

		fireEvent.blur(input)

		await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
	})
})
