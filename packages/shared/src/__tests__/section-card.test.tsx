// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SectionCard } from '../account/section-card'

describe('SectionCard', () => {
	it('puts the description in the column of the title, beside the action', () => {
		render(
			<SectionCard
				title="Password"
				description="A line under the title."
				action={<button type="button">Change</button>}
			/>,
		)

		const column = screen.getByRole('heading', { name: 'Password' }).parentElement

		expect(column).toContainElement(screen.getByText('A line under the title.'))

		expect(column).not.toContainElement(screen.getByRole('button', { name: 'Change' }))
	})
})
