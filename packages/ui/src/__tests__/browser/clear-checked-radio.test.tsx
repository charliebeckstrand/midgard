import type { ReactElement } from 'react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Rating } from '../../components/rating'
import { SwitchChoice } from '../../components/switch'
import { frames, present, renderUI } from '../helpers'

/**
 * A click on the radio that is on clears a Rating and a SwitchChoice. The radio must then be clear
 * in the DOM too, because a screen reader and the next key read the DOM. The file runs in the real
 * browser, because a click of a script does not show the order of the browser. There, React renders
 * the new value before the browser ends the click.
 */

const MODES = [
	{ value: 'ltl', label: 'LTL' },
	{ value: 'tl', label: 'TL' },
] as const

type Report = (value: unknown) => void

function ControlledRating({ report }: { report: Report }) {
	const [value, setValue] = useState<number | null>(3)

	return (
		<Rating
			aria-label="Score"
			value={value}
			onValueChange={(next) => {
				report(next)

				setValue(next)
			}}
		/>
	)
}

function ControlledChoice({ report }: { report: Report }) {
	const [value, setValue] = useState<'ltl' | 'tl' | null>('ltl')

	return (
		<SwitchChoice
			aria-label="Freight"
			options={MODES}
			value={value}
			onValueChange={(next) => {
				report(next)

				setValue(next)
			}}
		/>
	)
}

type Row = {
	name: string
	render: (report: Report) => ReactElement
	/** The value of the radio that is on. */
	on: string
	/** The values of the checked radios after the clear. */
	cleared: string[]
	/** The value that a second click sets. */
	again: unknown
}

const rows: Row[] = [
	{
		name: 'Rating',
		render: (report) => <Rating aria-label="Score" defaultValue={3} onValueChange={report} />,
		on: '3',
		cleared: [],
		again: 3,
	},
	{
		name: 'controlled Rating',
		render: (report) => <ControlledRating report={report} />,
		on: '3',
		cleared: [],
		again: 3,
	},
	{
		name: 'Rating with half steps',
		render: (report) => (
			<Rating aria-label="Score" step={0.5} defaultValue={2.5} onValueChange={report} />
		),
		on: '2.5',
		cleared: [],
		again: 2.5,
	},
	{
		name: 'SwitchChoice',
		render: (report) => (
			<SwitchChoice
				aria-label="Freight"
				options={MODES}
				defaultValue="ltl"
				onValueChange={report}
			/>
		),
		on: 'ltl',
		// The value of the off radio is the empty string.
		cleared: [''],
		again: 'ltl',
	},
	{
		name: 'controlled SwitchChoice',
		render: (report) => <ControlledChoice report={report} />,
		on: 'ltl',
		cleared: [''],
		again: 'ltl',
	},
]

describe('a click that clears the checked radio (real browser)', () => {
	it.each(rows)('$name: clears the radio, and a second click sets it', async (row) => {
		const report = vi.fn()

		const { container } = renderUI(row.render(report))

		const checked = () =>
			[...container.querySelectorAll<HTMLInputElement>('input:checked')].map((radio) => radio.value)

		const label = present(
			container.querySelector(`input[value="${row.on}"]`)?.closest('label'),
			'label',
		)

		expect(checked()).toEqual([row.on])

		await userEvent.click(label)

		await frames()

		expect(checked()).toEqual(row.cleared)

		expect(report.mock.calls).toEqual([[null]])

		await userEvent.click(label)

		await frames()

		expect(checked()).toEqual([row.on])

		expect(report.mock.calls).toEqual([[null], [row.again]])
	})
})
