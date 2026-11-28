import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, onTestFinished } from 'vitest'
import { bindComponentEvents } from '../debug/component-events.ts'
import { clearActions } from '../kit/actions.ts'
import { ExampleActions } from '../kit/example-actions.tsx'

const FILE = 'components/tabs/actions.tsx'

/** Waits for the Actions to tell their listeners, which they do one time for each task. */
const settle = () => act(() => Promise.resolve())

describe('ExampleActions', () => {
	it('shows nothing until a call, then each call newest first, and Clear empties it', async () => {
		onTestFinished(() => clearActions(FILE))

		const { container } = render(<ExampleActions file={FILE} />)

		expect(container).toBeEmptyDOMElement()

		const onValueChange = bindComponentEvents(FILE)(
			'component',
			'Tabs',
			'onValueChange',
			(_value: string) => {},
		)

		onValueChange('Payment')

		onValueChange('Shipping')

		await settle()

		const log = screen.getByRole('log', { name: 'Actions' })

		expect(log).toHaveAttribute('aria-live', 'off')

		expect([...log.querySelectorAll('li')].map((item) => item.textContent)).toEqual([
			'Tabs onValueChange("Shipping")',
			'Tabs onValueChange("Payment")',
		])

		fireEvent.click(screen.getByRole('button', { name: 'Clear' }))

		await settle()

		expect(container).toBeEmptyDOMElement()
	})

	it('shows only the calls of its own file', async () => {
		onTestFinished(() => clearActions('other.tsx'))

		const { container } = render(<ExampleActions file={FILE} />)

		bindComponentEvents('other.tsx')('component', 'Tabs', 'onValueChange', (_value: string) => {})(
			'Payment',
		)

		await settle()

		expect(container).toBeEmptyDOMElement()
	})
})
