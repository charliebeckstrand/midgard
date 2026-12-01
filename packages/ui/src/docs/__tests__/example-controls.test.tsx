import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Example } from '../kit/example/index.ts'
import Form from '../pages/primitives/skeleton/form.tsx'
import SwitchLocales, { type LocalePreset } from '../pages/providers/locale/switch-locales.tsx'

const header = (container: HTMLElement) => {
	const slot = container.querySelector<HTMLElement>('[data-slot="example-header"]')

	if (!slot) throw new Error('no example header')

	return slot
}

const instance = (container: HTMLElement) => {
	const slot = container.querySelector<HTMLElement>('[data-slot="example-instance"]')

	if (!slot) throw new Error('no example instance')

	return slot
}

describe('Example controls', () => {
	it('starts a switch at its start value, and a toggle reaches the prop', () => {
		const { container } = render(
			<Example of={Form} controls={{ loading: { label: 'Loading', start: true } }} />,
		)

		// The header holds the control, and the instance does not.
		const toggle = within(header(container)).getByRole('switch', { name: 'Loading' })

		expect(toggle).toBeChecked()

		expect(within(instance(container)).queryByRole('switch')).toBeNull()

		// Each Reveal of the form is busy while the form loads.
		const reveals = () => [...instance(container).querySelectorAll('[data-slot="reveal"]')]

		expect(reveals()).toHaveLength(5)

		expect(reveals().every((reveal) => reveal.getAttribute('aria-busy') === 'true')).toBe(true)

		fireEvent.click(toggle)

		expect(toggle).toBeUnchecked()

		expect(reveals().some((reveal) => reveal.hasAttribute('aria-busy'))).toBe(false)
	})

	it('maps a picked option back to its value, an object too', () => {
		const us: LocalePreset = { locale: 'en-US', currency: 'USD' }

		const jp: LocalePreset = { locale: 'ja-JP', currency: 'JPY' }

		const { container } = render(
			<Example
				of={SwitchLocales}
				controls={{
					preset: {
						label: 'Locale',
						start: us,
						options: [
							{ value: us, label: 'en-US', code: true },
							{ value: jp, label: 'ja-JP', code: true },
						],
					},
				}}
			/>,
		)

		const picker = within(header(container)).getByRole('combobox', { name: 'Locale' })

		expect(picker).toHaveTextContent('en-US')

		expect(within(instance(container)).getByRole('textbox')).toHaveValue('1,234.56')

		fireEvent.click(picker)

		fireEvent.click(screen.getByRole('option', { name: 'ja-JP' }))

		expect(picker).toHaveTextContent('ja-JP')

		expect(within(instance(container)).getByRole('textbox')).toHaveValue('1,235')
	})
})
