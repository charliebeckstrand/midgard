// @vitest-environment node
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { sameValues } from '../../modules/form/engine/form-dirty'
import { formReducer } from '../../modules/form/engine/form-reducer'
import { runValidators } from '../../modules/form/engine/form-validate'
import type {
	Errors,
	FieldCheck,
	FormAction,
	FormState,
	Touched,
	ValidateOn,
	Validators,
} from '../../modules/form/engine/types'

type Values = { name: string; age: number }

function initialState(): FormState<Values> {
	return {
		values: { name: '', age: 0 },
		defaults: { name: '', age: 0 },
		errors: {},
		touched: {},
		external: {},
		dirty: {},
		checks: {},
		waits: {},
		settledIssues: {},
		formError: null,
	}
}

const validators: Validators<Values> = {
	name: (value) => (value.length === 0 ? 'required' : undefined),
	age: (value) => (value < 18 ? 'too young' : undefined),
}

describe('runValidators', () => {
	it.each<
		[
			string,
			Validators<Values> | undefined,
			Values,
			Touched,
			ValidateOn,
			string[] | undefined,
			Errors,
		]
	>([
		[
			'returns empty when validate is undefined',
			undefined,
			{ name: '', age: 0 },
			{},
			'change',
			undefined,
			{},
		],
		[
			'runs every validator when validateOn is "change"',
			validators,
			{ name: '', age: 10 },
			{},
			'change',
			undefined,
			{ name: ['required'], age: ['too young'] },
		],
		[
			'skips untouched fields when validateOn is "touched"',
			validators,
			{ name: '', age: 10 },
			{ name: true },
			'touched',
			undefined,
			{ name: ['required'] },
		],
		[
			'skips every field when validateOn is "submit" and no fields are forced',
			validators,
			{ name: '', age: 10 },
			{},
			'submit',
			undefined,
			{},
		],
		[
			'forces validation for the listed fields regardless of validateOn',
			validators,
			{ name: '', age: 10 },
			{},
			'submit',
			['age'],
			{ age: ['too young'] },
		],
		[
			'records undefined for fields that pass validation',
			validators,
			{ name: 'ok', age: 30 },
			{},
			'change',
			undefined,
			{ name: undefined, age: undefined },
		],
		[
			'normalizes a string validator return into a single-element array',
			{ name: () => 'required' },
			{ name: '', age: 0 },
			{},
			'change',
			undefined,
			{ name: ['required'] },
		],
		[
			'keeps an array validator return as-is and collects every issue',
			{ name: () => ['too short', 'no digits'] },
			{ name: '', age: 0 },
			{},
			'change',
			undefined,
			{ name: ['too short', 'no digits'] },
		],
		[
			'normalizes an empty-array validator return to undefined',
			{ name: () => [] },
			{ name: '', age: 0 },
			{},
			'change',
			undefined,
			{ name: undefined },
		],
		[
			'skips fields without a registered validator',
			{ name: validators.name },
			{ name: 'ok', age: 0 },
			{},
			'change',
			['name', 'age'],
			{ name: undefined },
		],
	])('%s', (_name, validate, values, touched, validateOn, fields, expected) => {
		expect(runValidators(validate, values, touched, validateOn, fields)).toEqual({
			errors: expected,
			checks: {},
		})
	})
})

describe('runValidators with checks that wait', () => {
	it('gives a check for a validator that returns a promise, and no issue entry', async () => {
		const run = runValidators<Values>(
			{ name: async () => 'Taken.', age: validators.age },
			{ name: 'ada', age: 30 },
			{},
			'change',
		)

		expect(run.errors).toEqual({ age: undefined })

		expect(run.checks.name?.wait).toBe(0)

		await expect(run.checks.name?.run()).resolves.toEqual(['Taken.'])
	})

	it('gives a debounced validator a check that calls it only when it runs', async () => {
		const validate = vi.fn((value: string) => (value ? undefined : 'required'))

		const run = runValidators<Values>(
			{ name: { validate, debounce: 300 } },
			{ name: '', age: 0 },
			{},
			'change',
		)

		expect(run.checks.name?.wait).toBe(300)

		expect(validate).not.toHaveBeenCalled()

		await expect(run.checks.name?.run()).resolves.toEqual(['required'])

		expect(validate).toHaveBeenCalledWith('', { name: '', age: 0 })
	})

	it('gives no unhandled rejection for a check that rejects and that no field holds', async () => {
		const unhandled = vi.fn()

		process.on('unhandledRejection', unhandled)

		onTestFinished(() => {
			process.off('unhandledRejection', unhandled)
		})

		runValidators<Values>(
			{ name: () => Promise.reject(new Error('offline')) },
			{ name: 'ada', age: 0 },
			{},
			'change',
		)

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(unhandled).not.toHaveBeenCalled()
	})
})

/** A check that gives `issues`, for the reducer cases. */
function makeCheck(issues?: string[]): FieldCheck {
	return { run: () => Promise.resolve(issues), wait: 0 }
}

describe('formReducer', () => {
	describe('checks', () => {
		const pending: Validators<Values> = { name: () => new Promise(() => {}) }

		it('keeps the issues of a field while its new check runs', () => {
			const prior: FormState<Values> = { ...initialState(), errors: { name: ['required'] } }

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: 'ada',
				validate: pending,
				validateOn: 'change',
			})

			expect(next.errors).toBe(prior.errors)

			expect(Object.keys(next.checks)).toEqual(['name'])
		})

		it('starts a check for a field that a touch validates', () => {
			const next = formReducer(initialState(), {
				type: 'set-touched',
				names: ['name'],
				validate: pending,
				validateOn: 'touched',
			})

			expect(Object.keys(next.checks)).toEqual(['name'])
		})

		it('keeps the check in flight of a field that a touch marks', () => {
			const check = makeCheck()

			const prior: FormState<Values> = { ...initialState(), checks: { name: check } }

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name'],
				validate: pending,
				validateOn: 'change',
			})

			expect(next.touched).toEqual({ name: true })

			expect(next.checks.name).toBe(check)
		})

		it('runs again the check in flight of an untouched field when another field changes', () => {
			const check = makeCheck()

			const prior: FormState<Values> = { ...initialState(), checks: { name: check } }

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'age',
				value: 30,
				validate: pending,
				validateOn: 'change',
			})

			expect(next.checks.name).not.toBe(check)
		})

		it('drops the check of each field that new controlled values change', () => {
			const name = makeCheck()

			const age = makeCheck()

			const prior: FormState<Values> = { ...initialState(), checks: { name, age } }

			const next = formReducer(prior, { type: 'sync-values', values: { name: 'bob', age: 0 } })

			// The age keeps its value, so its check still validates it.
			expect(next.checks).toEqual({ age })
		})

		it('drops the check of a field that a later value validates at once', () => {
			const prior: FormState<Values> = { ...initialState(), checks: { name: makeCheck() } }

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				validateOn: 'change',
			})

			expect(next.checks).toEqual({})

			expect(next.errors.name).toEqual(['required'])
		})

		it('starts no check for another field whose issue is external', () => {
			const prior: FormState<Values> = {
				...initialState(),
				touched: { age: true },
				external: { age: true },
			}

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: 'ada',
				validate: { age: () => new Promise(() => {}) },
				validateOn: 'touched',
			})

			expect(next.checks).toBe(prior.checks)
		})

		it('lets an external issue drop the check of its field', () => {
			const prior: FormState<Values> = { ...initialState(), checks: { name: makeCheck() } }

			const next = formReducer(prior, {
				type: 'set-errors-external',
				errors: { name: ['Taken on the server.'] },
			})

			expect(next.checks).toEqual({})
		})

		it('lands the result of a check that its field still holds', () => {
			const check = makeCheck()

			const prior: FormState<Values> = { ...initialState(), checks: { name: check } }

			const next = formReducer(prior, {
				type: 'settle-checks',
				settled: [{ name: 'name', check, issues: ['Taken.'] }],
			})

			expect(next.errors).toEqual({ name: ['Taken.'] })

			expect(next.checks).toEqual({})
		})

		it('drops the result of a check that a later check replaced', () => {
			const prior: FormState<Values> = { ...initialState(), checks: { name: makeCheck() } }

			const next = formReducer(prior, {
				type: 'settle-checks',
				settled: [{ name: 'name', check: makeCheck(), issues: ['Taken.'] }],
			})

			expect(next).toBe(prior)
		})

		it('keeps the issues of a field whose check rejected', () => {
			const check = makeCheck()

			const prior: FormState<Values> = {
				...initialState(),
				errors: { name: ['required'] },
				checks: { name: check },
			}

			const next = formReducer(prior, {
				type: 'settle-checks',
				settled: [{ name: 'name', check, issues: null }],
			})

			expect(next.errors).toBe(prior.errors)

			expect(next.checks).toEqual({})
		})

		it.each<FormAction<Values>>([
			{ type: 'reset' },
			{ type: 'submit-validate', touched: {}, errors: {}, formError: null, waits: {} },
		])('drops each check on $type', (action) => {
			const prior: FormState<Values> = { ...initialState(), checks: { name: makeCheck() } }

			expect(formReducer(prior, action).checks).toEqual({})
		})
	})

	describe('set-value', () => {
		it('validates only the touched fields in the touched mode', () => {
			const prior: FormState<Values> = { ...initialState(), touched: { age: true } }

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				validateOn: 'touched',
			})

			expect(next.errors).toEqual({ age: ['too young'] })
		})

		it('updates the named field without touching others', () => {
			const next = formReducer(initialState(), {
				type: 'set-value',
				name: 'name',
				value: 'Ada',
				validate: undefined,
				validateOn: 'change',
			})

			expect(next.values).toEqual({ name: 'Ada', age: 0 })
		})

		it('marks the field dirty while its value differs from its default', () => {
			const write = (state: FormState<Values>, name: string) =>
				formReducer(state, {
					type: 'set-value',
					name,
					value: name === 'name' ? 'Ada' : 0,
					validate: undefined,
					validateOn: 'submit',
				})

			const dirty = write(initialState(), 'name')

			expect(dirty.dirty).toEqual({ name: true })

			expect(write(dirty, 'age').dirty).toBe(dirty.dirty)

			const clean = formReducer(dirty, {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				validateOn: 'change',
			})

			expect(clean.dirty).toEqual({})
		})

		it('compares a structured value with its default by content', () => {
			type Tagged = { tags: string[]; when: Date }

			const prior: FormState<Tagged> = {
				...initialState(),
				values: { tags: ['a'], when: new Date(0) },
				defaults: { tags: ['a'], when: new Date(0) },
			}

			const set = (name: keyof Tagged, value: unknown) =>
				formReducer(prior, {
					type: 'set-value',
					name,
					value,
					validate: undefined,
					validateOn: 'submit',
				})

			expect(set('tags', ['a']).dirty).toBe(prior.dirty)

			expect(set('when', new Date(0)).dirty).toBe(prior.dirty)

			expect(set('tags', ['a', 'b']).dirty).toEqual({ tags: true })
		})

		it('does not validate when validateOn is "submit"', () => {
			const prior: FormState<Values> = {
				values: { name: '', age: 0 },
				defaults: { name: '', age: 0 },
				errors: { name: ['stale'] },
				touched: {},
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				validateOn: 'submit',
			})

			expect(next.errors).toBe(prior.errors)

			expect(next.touched).toBe(prior.touched)
		})

		it('validates only the changed field when validateOn is "change"', () => {
			const next = formReducer(initialState(), {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				validateOn: 'change',
			})

			// toStrictEqual also fails on an undefined `age` key, so the untouched field did not validate.
			expect(next.errors).toStrictEqual({ name: ['required'] })
		})

		it.each<[string, Pick<FormState<Values>, 'errors' | 'touched'>]>([
			['is touched', { errors: {}, touched: { age: true } }],
			['has a result already', { errors: { age: undefined }, touched: {} }],
		])('also validates another field that %s when validateOn is "change"', (_name, prior) => {
			const next = formReducer(
				{ ...initialState(), ...prior },
				{
					type: 'set-value',
					name: 'name',
					value: '',
					validate: validators,
					validateOn: 'change',
				},
			)

			expect(next.errors).toEqual({ name: ['required'], age: ['too young'] })
		})

		it('updates a cross-field result when the other field changes', () => {
			type Passwords = { password: string; confirm: string }

			const match: Validators<Passwords> = {
				confirm: (value, values) => (value === values.password ? undefined : 'mismatch'),
			}

			const prior: FormState<Passwords> = {
				values: { password: 'abc', confirm: 'abd' },
				defaults: { password: '', confirm: '' },
				errors: { confirm: ['mismatch'] },
				touched: { password: true },
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'password',
				value: 'abd',
				validate: match,
				validateOn: 'change',
			})

			expect(next.errors).toEqual({ confirm: undefined })
		})

		describe('with a server issue on name', () => {
			function serverState(): FormState<Values> {
				return {
					values: { name: 'Ada', age: 30 },
					defaults: { name: '', age: 0 },
					errors: { name: ['taken'] },
					touched: { name: true, age: true },
					external: { name: true },
					dirty: {},
					checks: {},
					waits: {},
					settledIssues: {},
					formError: null,
				}
			}

			it.each<ValidateOn>(['touched', 'change'])(
				'keeps the issue when a sibling changes and validateOn is "%s"',
				(validateOn) => {
					const prior = serverState()

					const next = formReducer(prior, {
						type: 'set-value',
						name: 'age',
						value: 10,
						validate: validators,
						validateOn,
					})

					expect(next.errors).toEqual({ name: ['taken'], age: ['too young'] })

					expect(next.external).toBe(prior.external)
				},
			)

			it.each<ValidateOn>(['touched', 'change'])(
				'lands the result of name when name changes and validateOn is "%s"',
				(validateOn) => {
					const next = formReducer(serverState(), {
						type: 'set-value',
						name: 'name',
						value: 'Grace',
						validate: validators,
						validateOn,
					})

					expect(next.errors).toEqual({ name: undefined })

					expect(next.external).toEqual({})
				},
			)

			// Q2-C07: no validator result replaces the issue, so the change itself
			// clears it.
			it.each<ValidateOn>(['touched', 'change'])(
				'clears the issue of name when name has no validator and validateOn is "%s"',
				(validateOn) => {
					for (const validate of [undefined, { age: validators.age }]) {
						const next = formReducer(serverState(), {
							type: 'set-value',
							name: 'name',
							value: 'Grace',
							validate,
							validateOn,
						})

						expect(next.errors.name).toBeUndefined()

						expect(next.external).toEqual({})
					}
				},
			)

			it('drops name from external but keeps the issue when validateOn is "submit"', () => {
				const prior = serverState()

				const next = formReducer(prior, {
					type: 'set-value',
					name: 'name',
					value: 'Grace',
					validate: validators,
					validateOn: 'submit',
				})

				expect(next.errors).toBe(prior.errors)

				expect(next.external).toEqual({})
			})
		})

		it('keeps the same errors reference when no validator produces a new error', () => {
			const prior = initialState()

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: 'Ada',
				validate: undefined,
				validateOn: 'change',
			})

			expect(next.errors).toBe(prior.errors)
		})
	})

	describe('set-touched', () => {
		it('is a no-op when the field is already touched', () => {
			const prior: FormState<Values> = {
				values: { name: '', age: 0 },
				defaults: { name: '', age: 0 },
				errors: {},
				touched: { name: true },
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name'],
				validate: validators,
				validateOn: 'touched',
			})

			expect(next).toBe(prior)
		})

		it('marks the field touched and validates only that field', () => {
			const next = formReducer(initialState(), {
				type: 'set-touched',
				names: ['name'],
				validate: validators,
				validateOn: 'touched',
			})

			expect(next.touched).toEqual({ name: true })

			// toStrictEqual also fails on an undefined `age` key, so no other field validated.
			expect(next.errors).toStrictEqual({ name: ['required'] })
		})

		it('marks the field touched but does not validate when validateOn is "submit"', () => {
			const prior: FormState<Values> = {
				values: { name: '', age: 0 },
				defaults: { name: '', age: 0 },
				errors: { name: ['stale'] },
				touched: {},
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name'],
				validate: validators,
				validateOn: 'submit',
			})

			expect(next.touched).toEqual({ name: true })

			expect(next.errors).toBe(prior.errors)
		})

		it('marks each named field touched and validates only the fields that it marks', () => {
			const prior: FormState<Values> = {
				values: { name: '', age: 0 },
				defaults: { name: '', age: 0 },
				errors: { name: ['server'] },
				touched: { name: true },
				external: { name: true },
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name', 'age'],
				validate: validators,
				validateOn: 'touched',
			})

			expect(next.touched).toEqual({ name: true, age: true })

			expect(next.errors).toStrictEqual({ name: ['server'], age: ['too young'] })
		})
	})

	describe('set-errors-external', () => {
		it('merges external errors into existing errors', () => {
			const prior: FormState<Values> = {
				values: { name: '', age: 0 },
				defaults: { name: '', age: 0 },
				errors: { age: ['prev'] },
				touched: {},
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-errors-external',
				errors: { name: ['server says no'] },
			})

			expect(next.errors).toEqual({ age: ['prev'], name: ['server says no'] })
		})

		it('marks fields with non-empty errors as touched', () => {
			const next = formReducer(initialState(), {
				type: 'set-errors-external',
				errors: { name: ['bad'], age: undefined },
			})

			expect(next.touched).toEqual({ name: true })
		})

		it('does not mark fields touched when the issue list is empty', () => {
			const next = formReducer(initialState(), {
				type: 'set-errors-external',
				errors: { name: [] },
			})

			expect(next.touched).toEqual({})
		})

		it('records each key with an issue as external and drops each key without one', () => {
			const prior: FormState<Values> = {
				...initialState(),
				errors: { age: ['taken'] },
				touched: { age: true },
				external: { age: true },
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'set-errors-external',
				errors: { name: ['x'], age: undefined },
			})

			expect(next.external).toEqual({ name: true })
		})

		it('adds no entry for a cleared key that has none, so a sibling change does not validate it', () => {
			const cleared = formReducer(initialState(), {
				type: 'set-errors-external',
				errors: { age: undefined },
			})

			// toStrictEqual also fails on an undefined `age` key.
			expect(cleared.errors).toStrictEqual({})

			const next = formReducer(cleared, {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				validateOn: 'change',
			})

			expect(next.errors).toStrictEqual({ name: ['required'] })
		})

		it('clears the entry of a key that has one', () => {
			const next = formReducer(
				{ ...initialState(), errors: { age: ['too young'] } },
				{ type: 'set-errors-external', errors: { age: undefined } },
			)

			expect(next.errors).toStrictEqual({ age: undefined })
		})
	})

	describe('reset', () => {
		it('returns a clean state with the provided defaults', () => {
			const prior: FormState<Values> = {
				values: { name: 'dirty', age: 99 },
				defaults: { name: '', age: 0 },
				errors: { name: ['oops'] },
				touched: { name: true, age: true },
				external: { name: true },
				dirty: { name: true, age: true },
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'reset',
				defaults: { name: 'fresh', age: 21 },
			})

			expect(next).toEqual({
				values: { name: 'fresh', age: 21 },
				defaults: { name: 'fresh', age: 21 },
				errors: {},
				touched: {},
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			})
		})

		it('resets to the held defaults when none are given', () => {
			const defaults = { name: 'Ada', age: 30 }

			const prior: FormState<Values> = {
				values: { name: 'dirty', age: 99 },
				defaults,
				errors: { name: ['oops'] },
				touched: { name: true },
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, { type: 'reset' })

			expect(next.values).toEqual(defaults)

			expect(next.values).not.toBe(defaults)

			expect(next.defaults).toBe(defaults)
		})
	})

	describe('sync-values', () => {
		it('replaces values without touching errors or touched', () => {
			const prior: FormState<Values> = {
				values: { name: 'Ada', age: 30 },
				defaults: { name: '', age: 0 },
				errors: { age: ['too young'] },
				touched: { name: true },
				external: { age: true },
				dirty: { name: true, age: true },
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'sync-values',
				values: { name: 'Grace', age: 45 },
			})

			expect(next.values).toEqual({ name: 'Grace', age: 45 })

			expect(next.defaults).toBe(next.values)

			expect(next.dirty).toEqual({})

			expect(next.errors).toBe(prior.errors)

			expect(next.touched).toBe(prior.touched)

			expect(next.external).toBe(prior.external)
		})

		it('is a no-op when the values reference is unchanged', () => {
			const sharedValues = { name: 'Ada', age: 30 }

			const prior: FormState<Values> = {
				values: sharedValues,
				defaults: sharedValues,
				errors: {},
				touched: {},
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, { type: 'sync-values', values: sharedValues })

			expect(next).toBe(prior)
		})
	})

	describe('submit-validate', () => {
		it('replaces errors and touched while preserving values', () => {
			const prior: FormState<Values> = {
				values: { name: 'Ada', age: 30 },
				defaults: { name: '', age: 0 },
				errors: { name: ['stale'] },
				touched: {},
				external: { name: true },
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}

			const next = formReducer(prior, {
				type: 'submit-validate',
				formError: null,
				errors: { age: ['too young'] },
				touched: { name: true, age: true },
				waits: {},
			})

			expect(next.values).toBe(prior.values)

			expect(next.errors).toEqual({ age: ['too young'] })

			expect(next.touched).toEqual({ name: true, age: true })

			// The submit result replaces each external issue.
			expect(next.external).toEqual({})
		})
	})
})

describe('sameValues', () => {
	it('treats reference-equal values as equal', () => {
		const o = { a: 1 }

		expect(sameValues(o, o)).toBe(true)
	})

	it('handles primitives via Object.is', () => {
		expect(sameValues(1, 1)).toBe(true)

		expect(sameValues('a', 'a')).toBe(true)

		expect(sameValues(Number.NaN, Number.NaN)).toBe(true)

		expect(sameValues(0, -0)).toBe(false)

		expect(sameValues(null, undefined)).toBe(false)
	})

	it('compares Date by timestamp', () => {
		expect(sameValues(new Date(2026, 0, 1), new Date(2026, 0, 1))).toBe(true)

		expect(sameValues(new Date(2026, 0, 1), new Date(2026, 0, 2))).toBe(false)
	})

	it('compares arrays structurally', () => {
		expect(sameValues([], [])).toBe(true)

		expect(sameValues(['a', 'b'], ['a', 'b'])).toBe(true)

		expect(sameValues(['a', 'b'], ['a', 'c'])).toBe(false)

		expect(sameValues([1], [1, 2])).toBe(false)
	})

	it('compares plain objects structurally', () => {
		expect(sameValues({}, {})).toBe(true)

		expect(sameValues({ a: 1 }, { a: 1 })).toBe(true)

		expect(sameValues({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true)

		expect(sameValues({ a: 1, b: 2 }, { a: 1, b: 3 })).toBe(false)

		expect(sameValues({ a: 1 }, { a: 1, b: 2 })).toBe(false)
	})

	it('recurses into nested arrays and objects', () => {
		expect(
			sameValues({ tags: ['a', 'b'], meta: { x: 1 } }, { tags: ['a', 'b'], meta: { x: 1 } }),
		).toBe(true)

		expect(
			sameValues({ tags: ['a', 'b'], meta: { x: 1 } }, { tags: ['a', 'b'], meta: { x: 2 } }),
		).toBe(false)
	})

	it('falls back to reference equality for non-plain objects', () => {
		const f1 = new File([], 'a.txt')

		const f2 = new File([], 'a.txt')

		expect(sameValues(f1, f1)).toBe(true)

		expect(sameValues(f1, f2)).toBe(false)
	})
})
