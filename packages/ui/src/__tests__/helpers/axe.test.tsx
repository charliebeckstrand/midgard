import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { axe } from './axe'

describe('toHaveNoViolations', () => {
	it('passes for a button with a name', async () => {
		const { container } = render(<button type="button">Save</button>)

		expect(await axe(container)).toHaveNoViolations()
	})

	it('fails for a button with no name, and names the rule and the node', async () => {
		const { container } = render(<button type="button" />)

		const results = await axe(container)

		expect(() => expect(results).toHaveNoViolations()).toThrow(/button-name: .*\n {2}at button/)
	})
})
