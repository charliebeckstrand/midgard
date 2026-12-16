/**
 * A keystroke in one field of a form with many touched fields. Under
 * `validateOn: 'touched'`, each keystroke runs the validator of each touched
 * field. Under `'submit'`, a keystroke runs no validator. The difference
 * between the two rows of one size is thus the cost of the validators on a
 * keystroke. The async row gives each field a validator that returns a
 * promise, so each keystroke starts a check for each touched field. A change
 * to the validation lands with a row here and shows the delta.
 */

import { fireEvent } from '@testing-library/react'
import { Input } from '../components/input'
import { Form } from '../modules/form'
import type { ValidateOn } from '../modules/form/engine/types'
import { compareBenches } from './compare'
import { persistentTree } from './harness'

/** The field counts of the form. */
const SIZES = [10, 100, 500]

/** The validation trigger and the kind of validator of each row. */
const ROWS: Array<{ validateOn: ValidateOn; async: boolean }> = [
	{ validateOn: 'touched', async: false },
	{ validateOn: 'submit', async: false },
	{ validateOn: 'touched', async: true },
]

/** Requires a value. */
function required(value: unknown) {
	return value ? undefined : 'Required'
}

/** Requires a value, and gives the result as a promise. */
async function requiredAsync(value: unknown) {
	return required(value)
}

/** A form of `size` text fields, each with a value and a required validator. */
function KeystrokeForm({
	size,
	validateOn,
	async,
}: {
	size: number
	validateOn: ValidateOn
	async: boolean
}) {
	const names = Array.from({ length: size }, (_, index) => `f${index}`)

	const defaultValues = Object.fromEntries(names.map((name) => [name, 'value']))

	const validate = Object.fromEntries(names.map((name) => [name, async ? requiredAsync : required]))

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
		for (const { validateOn, async } of ROWS) {
			let keystroke = 0

			persistentTree(
				bench,
				<KeystrokeForm size={size} validateOn={validateOn} async={async} />,
				touchAll,
			).bench(`${size} fields · validateOn ${validateOn}${async ? ' · async' : ''}`, (input) => {
				keystroke++

				fireEvent.change(input, { target: { value: `value ${keystroke}` } })
			})
		}
	}
})
