import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Components from '../pages/primitives/mark/components.tsx'
import Form from '../pages/primitives/skeleton/form.tsx'
import type { LocalePreset } from '../pages/providers/locale/switch-locales.tsx'
import SwitchLocales from '../pages/providers/locale/switch-locales.tsx'
import { ExamplePage } from './helpers/example-page.tsx'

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
			<ExamplePage of={Form} controls={{ loading: { label: 'Loading', start: true } }} />,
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
			<ExamplePage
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

	it('gives the label of an option its language, in the picker and in its options', () => {
		const us: LocalePreset = { locale: 'en-US', currency: 'USD' }

		const { container } = render(
			<ExamplePage
				of={SwitchLocales}
				controls={{
					preset: {
						label: 'Locale',
						start: us,
						options: [{ value: us, label: 'Deutsch', lang: 'de' }],
					},
				}}
			/>,
		)

		const picker = within(header(container)).getByRole('combobox', { name: 'Locale' })

		expect(within(picker).getByText('Deutsch')).toHaveAttribute('lang', 'de')

		fireEvent.click(picker)

		const option = screen.getByRole('option', { name: 'Deutsch' })

		expect(within(option).getByText('Deutsch')).toHaveAttribute('lang', 'de')
	})

	it('keeps the value of a control when the reader changes another one', () => {
		const Values = (values: { first: boolean; second: boolean }) => <p>{JSON.stringify(values)}</p>

		const { container } = render(
			<ExamplePage
				of={Values}
				controls={{
					first: { label: 'First', start: false },
					second: { label: 'Second', start: false },
				}}
			/>,
		)

		fireEvent.click(within(header(container)).getByRole('switch', { name: 'First' }))

		fireEvent.click(within(header(container)).getByRole('switch', { name: 'Second' }))

		expect(instance(container)).toHaveTextContent('{"first":true,"second":true}')
	})

	it('puts the controls on one line each on a phone, and on one row with space between from sm', () => {
		const { container } = render(
			<ExamplePage
				of={Components}
				remount="replay"
				controls={{
					component: {
						label: 'Component',
						start: 'Segment',
						options: [{ value: 'Segment', label: 'Segment' }],
					},
					slowMotion: { label: 'Slow motion', start: false },
				}}
			/>,
		)

		const slowMotion = within(header(container)).getByRole('switch', { name: 'Slow motion' })

		const group = [...header(container).children].find((child) => child.contains(slowMotion))

		// The two controls share one group of the header.
		expect(group?.contains(within(header(container)).getByRole('combobox'))).toBe(true)

		expect(group?.classList).toContain('flex-col')

		expect(group?.classList).toContain('sm:flex-row')

		expect(group?.classList).toContain('sm:justify-between')

		// Replay keeps its own place at the end of the header.
		const replay = within(header(container)).getByRole('button', { name: 'Replay' })

		expect(group?.contains(replay)).toBe(false)
	})
})
