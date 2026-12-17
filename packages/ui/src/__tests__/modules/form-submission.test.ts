// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { SubmitValidation } from '../../modules/form/engine/form-submission'
import {
	extractFieldErrors,
	hasFieldIssues,
	invalidFields,
	settleSubmit,
	toError,
	validateSubmit,
} from '../../modules/form/engine/form-submission'
import { FORM_OUTPUT, FORM_RULE } from '../../modules/form/engine/form-validate'
import type { SchemaValidators, Validators } from '../../modules/form/engine/types'
import { isThenable } from '../../utilities/is-thenable'

type Values = { name: string; age: number }

const validators: Validators<Values> = {
	name: (value) => (value ? undefined : 'Enter a name.'),
	age: (value) => (value >= 18 ? undefined : ['Too young.', 'Ask a parent.']),
}

/** The verdict of a validation that gives it at once. Fails on a verdict that waits. */
function verdictNow<O>(
	validation: SubmitValidation<O> | Promise<SubmitValidation<O>>,
): SubmitValidation<O> {
	if (isThenable(validation)) throw new Error('The validation waits.')

	return validation
}

describe('validateSubmit', () => {
	it('runs each validator', () => {
		const { errors, refused } = verdictNow(validateSubmit(validators, { name: '', age: 20 }))

		expect(errors).toEqual({ name: ['Enter a name.'], age: undefined })

		expect(refused).toBe(true)
	})

	it('does not refuse a submit with no issue', () => {
		const result = verdictNow(validateSubmit(validators, { name: 'Jane', age: 30 }))

		expect(result.refused).toBe(false)
	})

	it('does not refuse a form with no validators', () => {
		const values = { name: '', age: 0 }

		const result = validateSubmit(undefined, values)

		expect(result).toEqual({
			touched: { name: true, age: true },
			errors: {},
			formError: null,
			refused: false,
			output: values,
			waits: {},
		})
	})

	it('gives no output for a refused submit', () => {
		expect(verdictNow(validateSubmit(validators, { name: '', age: 20 })).output).toBeUndefined()
	})
})

describe('validateSubmit with checks that wait', () => {
	it('runs a debounced validator at once, and waits for each promise', async () => {
		const validation = validateSubmit<Values, never>(
			{
				name: { validate: async () => 'Taken.', debounce: 300 },
				age: validators.age,
			},
			{ name: 'ada', age: 30 },
		)

		await expect(validation).resolves.toEqual({
			touched: { name: true, age: true },
			errors: { name: ['Taken.'], age: undefined },
			formError: null,
			refused: true,
			output: undefined,
			waits: { name: true },
		})
	})

	it('keeps the issues of the validators that give them at once', async () => {
		const validation = validateSubmit<Values, never>(
			{ name: validators.name, age: async () => undefined },
			{ name: '', age: 30 },
		)

		await expect(validation).resolves.toMatchObject({
			errors: { name: ['Enter a name.'], age: undefined },
			refused: true,
		})
	})

	it('waits for the rule of the whole form and the output', async () => {
		const values = { name: 'ada', age: 30 }

		const map = {
			[FORM_RULE]: async () => undefined,
			[FORM_OUTPUT]: async () => 'output',
		} as unknown as SchemaValidators<Values, string>

		await expect(validateSubmit(map, values)).resolves.toMatchObject({
			refused: false,
			output: 'output',
		})
	})
})

describe('invalidFields', () => {
	it('keeps only the fields with an issue', () => {
		expect(invalidFields({ name: ['Enter a name.'], age: undefined, email: [] })).toEqual({
			name: ['Enter a name.'],
		})
	})
})

describe('extractFieldErrors', () => {
	it('reads the fieldErrors of a result', () => {
		expect(extractFieldErrors({ fieldErrors: { name: 'Taken.' } })).toEqual({ name: 'Taken.' })
	})

	it.each([
		['undefined', undefined],
		['null', null],
		['a string', 'done'],
		['an object with no fieldErrors', { ok: true }],
		['a null fieldErrors', { fieldErrors: null }],
		['a string fieldErrors', { fieldErrors: 'Taken.' }],
	])('gives undefined for %s', (_label, raw) => {
		expect(extractFieldErrors(raw)).toBeUndefined()
	})
})

describe('hasFieldIssues', () => {
	it('counts an empty string as an issue', () => {
		expect(hasFieldIssues({ name: '' })).toBe(true)
	})

	it('counts no issue for entries that clear their field', () => {
		expect(hasFieldIssues({ name: undefined, age: [] })).toBe(false)
	})
})

describe('toError', () => {
	it('keeps an Error', () => {
		const error = new Error('Busy.')

		expect(toError(error)).toBe(error)
	})

	it('wraps another thrown value', () => {
		expect(toError('Busy.')).toEqual(new Error('Busy.'))
	})
})

describe('settleSubmit', () => {
	it('runs done after a submit that resolves', async () => {
		const calls: string[] = []

		await settleSubmit(
			async () => {
				calls.push('submit')
			},
			() => calls.push('done'),
		)

		expect(calls).toEqual(['submit', 'done'])
	})

	it('runs done after a submit that throws, and passes the throw on', async () => {
		const calls: string[] = []

		await expect(
			settleSubmit(
				() => Promise.reject(new Error('Busy.')),
				() => calls.push('done'),
			),
		).rejects.toThrow('Busy.')

		expect(calls).toEqual(['done'])
	})
})
