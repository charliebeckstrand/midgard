// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
	extractFieldErrors,
	hasFieldIssues,
	invalidFields,
	isRefused,
	settleSubmit,
	toError,
	validateSubmit,
} from '../../modules/form/engine/form-submission'
import type { WithFormRule } from '../../modules/form/engine/form-validate'
import { FORM_RULE } from '../../modules/form/engine/form-validate'
import type { FieldCheck, Validators } from '../../modules/form/engine/types'

type Values = { name: string; age: number }

const validators: Validators<Values> = {
	name: (value) => (value ? undefined : 'Enter a name.'),
	age: (value) => (value >= 18 ? undefined : ['Too young.', 'Ask a parent.']),
}

describe('validateSubmit', () => {
	it('runs each rule, and marks each field touched', () => {
		expect(validateSubmit(validators, undefined, {}, { name: '', age: 20 })).toEqual({
			touched: { name: true, age: true },
			errors: { name: ['Enter a name.'], age: undefined },
			formError: null,
			checks: {},
		})
	})

	it('gives no issue for a form with no rules', () => {
		expect(validateSubmit(undefined, undefined, {}, { name: '', age: 0 })).toEqual({
			touched: { name: true, age: true },
			errors: {},
			formError: null,
			checks: {},
		})
	})

	it('keeps the answer of a check, and opens the others with no debounce', () => {
		const ask = async () => undefined

		const name: FieldCheck = { about: 'ada', ask, wait: 300, result: { issues: ['Taken.'] } }

		const { errors, checks } = validateSubmit<Values, never>(
			undefined,
			{ name: { ask }, age: { ask, debounce: 300 } },
			{ name },
			{ name: 'ada', age: 30 },
		)

		expect(errors).toEqual({ name: ['Taken.'], age: undefined })

		expect(checks.name).toBe(name)

		expect(checks.age).toMatchObject({ about: 30, wait: 0 })
	})

	it('runs the rule and the question of each field in a row, and marks each field touched', () => {
		type Trip = { stops: { place: string; day?: number; note?: string }[] }

		const { touched, errors, checks } = validateSubmit<Trip, never>(
			{ stops: { row: { day: (day) => (day ? undefined : 'Enter a day.') } } },
			{ stops: { row: { place: { ask: async () => undefined } } } },
			{},
			{ stops: [{ place: 'a', note: '' }] },
		)

		expect(touched).toEqual({
			stops: true,
			'stops.0.place': true,
			'stops.0.day': true,
			'stops.0.note': true,
		})

		expect(errors).toEqual({ 'stops.0.day': ['Enter a day.'], 'stops.0.place': undefined })

		expect(checks).toMatchObject({ 'stops.0.place': { about: 'a', wait: 0 } })
	})

	it('gives the rule of the whole form the values and the issues of the fields', () => {
		const rule = vi.fn(() => 'Accept the terms.')

		const validate: WithFormRule<Values> = { ...validators, [FORM_RULE]: rule }

		const values = { name: '', age: 30 }

		const { formError } = validateSubmit(validate, undefined, {}, values)

		expect(formError).toBe('Accept the terms.')

		expect(rule).toHaveBeenCalledWith(values, { name: ['Enter a name.'], age: undefined })
	})
})

describe('isRefused', () => {
	it.each([
		['no issue', {}, null, false],
		['a field that passes', { name: undefined }, null, false],
		['the issue of a field', { name: ['Taken.'] }, null, true],
		['the issue of the whole form', {}, 'Busy.', true],
		['an empty issue of the whole form', {}, '', true],
	])('decides on %s', (_label, errors, formError, refused) => {
		expect(isRefused(errors, formError)).toBe(refused)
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
