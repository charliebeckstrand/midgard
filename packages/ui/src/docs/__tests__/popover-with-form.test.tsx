import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import WithForm from '../pages/components/popover/with-form.tsx'

describe('the With form example of Popover', () => {
	it('shows the saved name and closes', async () => {
		render(<WithForm />)

		fireEvent.click(screen.getByRole('button', { name: 'Rename' }))

		const name = await screen.findByRole('textbox', { name: 'Name' })

		fireEvent.change(name, { target: { value: 'Yearly report' } })

		fireEvent.click(screen.getByRole('button', { name: 'Save' }))

		expect(screen.getByText(/^Value:/)).toHaveTextContent('Value: Yearly report')

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})
})
