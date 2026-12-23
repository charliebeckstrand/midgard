import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { bindComponentEvents } from '../debug/component-events.ts'
import { setDebugging } from '../debug/debug.ts'
import { clearActions } from '../kit/example/example-action-log.ts'
import { ExampleActions } from '../kit/example/example-actions.tsx'
import AlertControlled from '../pages/components/alert/controlled.tsx'
import { ExamplePage } from './helpers/example-page.tsx'

const FILE = 'components/tabs/actions.tsx'

/** A file whose Actions show on each load. */
const CONTROLLED = 'components/alert/controlled.tsx'

/** No element after the Actions, for the tests that do not move the focus. */
const NO_FOCUS = { current: null }

/** Waits for the Actions to tell their listeners, which they do one time for each task. */
const settle = () => act(() => Promise.resolve())

describe('ExampleActions', () => {
	beforeEach(() => setDebugging(true))

	afterEach(() => setDebugging(false))

	it('shows nothing until a call, then each call newest first, and Clear empties it', async () => {
		onTestFinished(() => clearActions(FILE))

		const { container } = render(<ExampleActions files={[FILE]} returnFocusTo={NO_FOCUS} />)

		expect(container).toBeEmptyDOMElement()

		const onValueChange = bindComponentEvents(FILE)('Tabs', 'onValueChange', (_value: string) => {})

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

	it('shows None before the first call when always, with Clear hidden', () => {
		render(<ExampleActions files={[FILE]} always returnFocusTo={NO_FOCUS} />)

		expect(screen.getByRole('log', { name: 'Actions' })).toHaveTextContent('None')

		expect(screen.getByText('Clear')).toHaveClass('invisible')
	})

	it('shows only the calls of its own file', async () => {
		onTestFinished(() => clearActions('other.tsx'))

		const { container } = render(<ExampleActions files={[FILE]} returnFocusTo={NO_FOCUS} />)

		bindComponentEvents('other.tsx')('Tabs', 'onValueChange', (_value: string) => {})('Payment')

		await settle()

		expect(container).toBeEmptyDOMElement()
	})

	it('shows the calls of each of its files together, newest first', async () => {
		onTestFinished(() => {
			clearActions(FILE)

			clearActions('components/tabs/parts.tsx')
		})

		render(<ExampleActions files={[FILE, 'components/tabs/parts.tsx']} returnFocusTo={NO_FOCUS} />)

		bindComponentEvents(FILE)('Tabs', 'onValueChange', (_value: string) => {})('Payment')

		bindComponentEvents('components/tabs/parts.tsx')('Switch', 'onChange', (_on: boolean) => {})(
			true,
		)

		await settle()

		const log = screen.getByRole('log', { name: 'Actions' })

		expect([...log.querySelectorAll('li')].map((item) => item.textContent)).toEqual([
			'Switch onChange(true)',
			'Tabs onValueChange("Payment")',
		])
	})

	it('moves the focus of Clear to "Show code", so a clear does not drop it to the body', async () => {
		onTestFinished(() => clearActions(CONTROLLED))

		render(<ExamplePage of={AlertControlled} files={[CONTROLLED]} />)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		await settle()

		const clear = screen.getByRole('button', { name: 'Clear' })

		clear.focus()

		fireEvent.click(clear)

		await settle()

		expect(clear).toHaveClass('invisible')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show code' }))
	})

	it('empties on Reset, because the example goes back to its first state', async () => {
		onTestFinished(() => clearActions(CONTROLLED))

		render(<ExamplePage of={AlertControlled} files={[CONTROLLED]} remount="reset" />)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		await settle()

		const log = screen.getByRole('log', { name: 'Actions' })

		expect(log).toHaveTextContent('Alert onOpenChange(false)')

		fireEvent.click(await screen.findByRole('button', { name: 'Reset' }))

		await settle()

		expect(log).toHaveTextContent('None')
	})
})
