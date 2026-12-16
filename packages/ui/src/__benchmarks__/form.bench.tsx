/**
 * A keystroke in one field of a form with many touched fields. Under
 * `validateOn: 'touched'`, each keystroke runs the validator of each touched
 * field. Under `'submit'`, a keystroke runs no validator. The difference
 * between the two rows of one size is thus the cost of the validators on a
 * keystroke. A change to the validation, such as async validators, lands with
 * a row here and shows the delta.
 */

import { fireEvent } from '@testing-library/react'
import { Input } from '../components/input'
import { Form } from '../modules/form'
import type { ValidateOn } from '../modules/form/engine/types'
import { compareBenches } from './compare'
import { persistentTree } from './harness'

/** The field counts of the form. */
const SIZES = [10, 100, 500]

/** The validation triggers that the rows compare. */
const TRIGGERS: ValidateOn[] = ['touched', 'submit']

/** A form of `size` text fields, each with a value and a required validator. */
function KeystrokeForm({ size, validateOn }: { size: number; validateOn: ValidateOn }) {
	const names = Array.from({ length: size }, (_, index) => `f${index}`)

	const defaultValues = Object.fromEntries(names.map((name) => [name, 'value']))

	const validate = Object.fromEntries(
		names.map((name) => [name, (value: unknown) => (value ? undefined : 'Required')]),
	)

	return (
		<Form defaultValues={defaultValues} validate={validate} validateOn={validateOn}>
			{names.map((name) => (
				<Input key={name} name={name} aria-label={name} />
			))}
		</Form>
	)
}

/**
 * Touches each field with a blur, outside the timed region. Returns the first
 * field, which the keystrokes type into.
 */
function touchAll(container: HTMLElement): HTMLInputElement {
	const inputs = container.querySelectorAll('input')

	for (const input of inputs) fireEvent.blur(input)

	return inputs[0] as HTMLInputElement
}

compareBenches('Form · keystroke with each field touched', (bench) => {
	for (const size of SIZES) {
		for (const validateOn of TRIGGERS) {
			let keystroke = 0

			persistentTree(bench, <KeystrokeForm size={size} validateOn={validateOn} />, touchAll).bench(
				`${size} fields · validateOn ${validateOn}`,
				(input) => {
					keystroke++

					fireEvent.change(input, { target: { value: `value ${keystroke}` } })
				},
			)
		}
	}
})
