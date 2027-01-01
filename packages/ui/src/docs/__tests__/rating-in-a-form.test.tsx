import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderUI } from '../../__tests__/helpers/render-ui.tsx'
import { setupUser } from '../../__tests__/helpers/setup-user.ts'
import InAForm from '../pages/components/rating/in-a-form.tsx'

const ISSUE = 'Select a score from 1 to 5.'

describe('the Rating example in a form', () => {
	it('refuses a submit with no score', async () => {
		const user = setupUser()

		renderUI(<InAForm />)

		await user.click(screen.getByRole('button', { name: 'Send review' }))

		expect(await screen.findByText(ISSUE)).toBeInTheDocument()
	})

	it('refuses a submit after the reader clears the score', async () => {
		const user = setupUser()

		renderUI(<InAForm />)

		const star = screen.getAllByRole('radio')[2] as HTMLInputElement

		await user.click(star)

		expect(star).toBeChecked()

		await user.click(star)

		await waitFor(() => expect(star).toBeUnchecked())

		await user.click(screen.getByRole('button', { name: 'Send review' }))

		expect(await screen.findByText(ISSUE)).toBeInTheDocument()
	})

	it('submits the lowest score', async () => {
		const user = setupUser()

		renderUI(<InAForm />)

		await user.click(screen.getAllByRole('radio')[0] as HTMLInputElement)

		const send = screen.getByRole('button', { name: 'Send review' })

		await user.click(send)

		await waitFor(() => expect(send).toHaveAttribute('aria-busy', 'true'))

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})
})
