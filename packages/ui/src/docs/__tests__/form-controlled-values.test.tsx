import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, onTestFinished, vi } from 'vitest'
import { it, onFakeClock } from '../../__tests__/helpers/fake-clock'
import ControlledValues from '../pages/modules/form/controlled-values.tsx'

// The form syncs `values` only on a change of reference. So each press of
// Clear must give a new reference, also when the form shows no profile.

function setup() {
	render(<ControlledValues />)

	return {
		name: screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }),
		email: screen.getByRole<HTMLInputElement>('textbox', { name: 'Email' }),
		load: screen.getByRole('button', { name: 'Load profile' }),
	}
}

const getClear = () => screen.getByRole('button', { name: 'Clear' })

const queryClear = () => screen.queryByRole('button', { name: 'Clear' })

describe('ControlledValues', () => {
	// A case can end while a profile loads. On the fake clock, the setup runs the
	// timer of that load. On the real clock, it can fire after jsdom is gone.
	onFakeClock()

	it('shows Clear only while a field holds a value', () => {
		const { name, email } = setup()

		expect(queryClear()).toBeNull()

		for (const field of [name, email]) {
			fireEvent.change(field, { target: { value: 'Typed' } })

			expect(getClear()).toBeInTheDocument()

			fireEvent.change(field, { target: { value: '' } })

			expect(queryClear()).toBeNull()
		}
	})

	it('clears typed text before a profile loads, and moves the focus to "Load profile"', () => {
		const { name, load } = setup()

		fireEvent.change(name, { target: { value: 'Typed' } })

		getClear().focus()

		fireEvent.click(getClear())

		expect(name.value).toBe('')

		expect(queryClear()).toBeNull()

		expect(load).toHaveFocus()
	})

	it('disables the fields, and not "Load profile", while a profile loads', async ({ clock }) => {
		const { name, load } = setup()

		load.focus()

		fireEvent.click(load)

		expect(name).toBeDisabled()

		expect(load).toBeEnabled()

		expect(load).toHaveFocus()

		await clock.advance(1000)

		expect(name).toBeEnabled()
	})

	it('submits nothing on a press of its buttons', () => {
		const { name, load } = setup()

		const onSubmit = vi.fn()

		document.addEventListener('submit', onSubmit)

		onTestFinished(() => document.removeEventListener('submit', onSubmit))

		fireEvent.change(name, { target: { value: 'Typed' } })

		fireEvent.click(getClear())

		fireEvent.click(load)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('clears typed text on a second Clear after a load', async ({ clock }) => {
		const { name, load } = setup()

		fireEvent.click(load)

		await clock.advance(1000)

		expect(name.value).toBe('Arlene McCoy')

		fireEvent.click(getClear())

		expect(name.value).toBe('')

		fireEvent.change(name, { target: { value: 'Typed' } })

		fireEvent.click(getClear())

		expect(name.value).toBe('')
	})
})
