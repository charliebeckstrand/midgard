// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { formReducer } from '../../modules/form/engine/form-reducer'
import { validateFields, validatedFields } from '../../modules/form/engine/form-validate'
import type {
	CheckResult,
	Errors,
	FieldCheck,
	FormAction,
	FormChecks,
	FormState,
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
		settledIssues: {},
		rows: {},
		nextRow: 0,
		formError: null,
		submitted: null,
	}
}

const validators: Validators<Values> = {
	name: (value) => (value.length === 0 ? 'required' : undefined),
	age: (value) => (value < 18 ? 'too young' : undefined),
}

/** A check about `about` that asks nothing, for the reducer cases. */
function makeCheck(about: unknown, result?: CheckResult): FieldCheck {
	return { about, ask: () => new Promise(() => {}), wait: 0, result }
}

describe('validatedFields', () => {
	it('names each field with a rule or a question one time', () => {
		const ask = async () => undefined

		const { values } = initialState()

		expect(
			validatedFields<Values>(
				{ validate: { name: validators.name }, questions: { name: { ask }, age: { ask } } },
				values,
			),
		).toEqual(['name', 'age'])

		expect(validatedFields<Values>({ validate: undefined, questions: undefined }, values)).toEqual(
			[],
		)
	})
})

describe('validateFields', () => {
	it.each<[string, Validators<Values> | undefined, Values, string[], Errors]>([
		[
			'runs the rule of each named field',
			validators,
			{ name: '', age: 10 },
			['name', 'age'],
			{ name: ['required'], age: ['too young'] },
		],
		['runs no other rule', validators, { name: '', age: 10 }, ['age'], { age: ['too young'] }],
		[
			'records undefined for a field that passes',
			validators,
			{ name: 'ok', age: 30 },
			['name', 'age'],
			{ name: undefined, age: undefined },
		],
		[
			'keeps each issue of an array',
			{ name: () => ['too short', 'no digits'] },
			{ name: '', age: 0 },
			['name'],
			{ name: ['too short', 'no digits'] },
		],
		[
			'normalizes an empty array to undefined',
			{ name: () => [] },
			{ name: '', age: 0 },
			['name'],
			{ name: undefined },
		],
	])('%s', (_name, validate, values, names, errors) => {
		const held = {}

		const run = validateFields({ validate, questions: undefined }, held, values, names, true)

		expect(run.errors).toStrictEqual(errors)

		expect(run.checks).toBe(held)
	})

	it('opens a check for a field whose rule passes, and asks nothing', async () => {
		const ask = vi.fn(async () => 'Taken.')

		const { errors, checks } = validateFields<Values>(
			{ validate: validators, questions: { name: { ask, debounce: 300 } } },
			{},
			{ name: 'ada', age: 0 },
			['name'],
			true,
		)

		expect(errors).toStrictEqual({ name: undefined })

		expect(checks.name).toMatchObject({ about: 'ada', wait: 300 })

		expect(ask).not.toHaveBeenCalled()

		await expect(checks.name?.ask(new AbortController().signal)).resolves.toEqual(['Taken.'])
	})

	it('drops the check of a field whose rule gives an issue', () => {
		const held = { name: makeCheck('ada', { issues: ['Taken.'] }), age: makeCheck(1) }

		const { errors, checks } = validateFields<Values>(
			{ validate: validators, questions: { name: { ask: async () => undefined } } },
			held,
			{ name: '', age: 1 },
			['name'],
			true,
		)

		expect(errors).toStrictEqual({ name: ['required'] })

		expect(checks).toStrictEqual({ age: held.age })
	})

	it('keeps the check and its answer while the question stays the same', () => {
		const held = { name: makeCheck('ada', { issues: ['Taken.'] }) }

		const { errors, checks } = validateFields<Values>(
			{
				validate: validators,
				questions: { name: { ask: async () => undefined, about: (value) => value.trim() } },
			},
			held,
			{ name: 'ada ', age: 0 },
			['name'],
			true,
		)

		expect(errors).toStrictEqual({ name: ['Taken.'] })

		expect(checks).toBe(held)
	})
})

describe('formReducer', () => {
	describe('checks', () => {
		const questions: FormChecks<Values> = {
			name: { ask: async () => undefined },
			age: { ask: async () => undefined },
		}

		it('opens a check that waits for its debounce on a change, and clears the old answer', () => {
			const prior: FormState<Values> = {
				...initialState(),
				errors: { name: ['Taken.'] },
				checks: { name: makeCheck('ada', { issues: ['Taken.'] }) },
			}

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: 'adam',
				validate: undefined,
				questions,
				validateOn: 'change',
			})

			expect(next.errors).toStrictEqual({ name: undefined })

			expect(next.checks).toStrictEqual({
				name: { about: 'adam', ask: expect.any(Function), wait: 400 },
			})
		})

		it('opens a check with no wait on a touch, and keeps one that asks the same', () => {
			const age = makeCheck(0)

			const next = formReducer(
				{ ...initialState(), checks: { age } },
				{
					type: 'set-touched',
					names: ['name', 'age'],
					validate: undefined,
					questions,
					validateOn: 'touched',
				},
			)

			expect(next.checks.name).toMatchObject({ about: '', wait: 0 })

			expect(next.checks.age).toBe(age)
		})

		it('opens a failed check again on the first blur, and not on a change of another field', () => {
			const name = makeCheck('', 'failed')

			const prior: FormState<Values> = {
				...initialState(),
				errors: { name: undefined },
				checks: { name },
			}

			const changed = formReducer(prior, {
				type: 'set-value',
				name: 'age',
				value: 30,
				validate: undefined,
				questions: { name: questions.name },
				validateOn: 'change',
			})

			expect(changed.checks.name).toBe(name)

			const touched = formReducer(prior, {
				type: 'set-touched',
				names: ['name'],
				validate: undefined,
				questions,
				validateOn: 'change',
			})

			expect(touched.checks.name).toMatchObject({ about: '', wait: 0 })

			expect(touched.checks.name?.result).toBeUndefined()
		})

		it('opens no check for another field whose issue is external', () => {
			const prior: FormState<Values> = {
				...initialState(),
				touched: { age: true },
				external: { age: true },
			}

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'name',
				value: 'ada',
				validate: undefined,
				questions: { age: questions.age },
				validateOn: 'touched',
			})

			expect(next.checks).toBe(prior.checks)
		})

		it('drops each check whose question changes with new controlled values', () => {
			const name = makeCheck('ada')

			const age = makeCheck(0)

			const next = formReducer(
				{ ...initialState(), checks: { name, age } },
				{ type: 'sync-values', values: { name: 'grace', age: 0 }, questions },
			)

			expect(next.checks).toStrictEqual({ age })
		})

		it('keeps the checks when new controlled values change no question', () => {
			const prior: FormState<Values> = { ...initialState(), checks: { age: makeCheck(0) } }

			const next = formReducer(prior, {
				type: 'sync-values',
				values: { name: 'grace', age: 0 },
				questions,
			})

			expect(next.checks).toBe(prior.checks)
		})

		it('lets an external issue drop the check of its field', () => {
			const next = formReducer(
				{ ...initialState(), checks: { name: makeCheck('ada') } },
				{ type: 'set-errors-external', errors: { name: ['Refused.'] } },
			)

			expect(next.checks).toEqual({})
		})

		it('lands the issue of a check that its field still holds', () => {
			const check = makeCheck('ada')

			const result: CheckResult = { issues: ['Taken.', 'Too short.'] }

			const next = formReducer(
				{ ...initialState(), checks: { name: check } },
				{ type: 'settle-checks', settled: [{ check, result }] },
			)

			expect(next.errors).toEqual({ name: ['Taken.', 'Too short.'] })

			expect(next.checks).toEqual({ name: { ...check, result } })

			expect(next.settledIssues).toEqual({ name: 'Taken.' })
		})

		it.each<CheckResult>([{ issues: undefined }, 'failed'])(
			'gives no issue for the result %o, and holds it',
			(result) => {
				const check = makeCheck('ada')

				const next = formReducer(
					{ ...initialState(), checks: { name: check }, settledIssues: { name: 'Taken.' } },
					{ type: 'settle-checks', settled: [{ check, result }] },
				)

				expect(next.errors).toStrictEqual({ name: undefined })

				expect(next.checks.name?.result).toBe(result)

				expect(next.settledIssues).toEqual({})
			},
		)

		it('drops the result of a check that a later check replaced', () => {
			const prior: FormState<Values> = { ...initialState(), checks: { name: makeCheck('adam') } }

			const next = formReducer(prior, {
				type: 'settle-checks',
				settled: [{ check: makeCheck('ada'), result: { issues: ['Taken.'] } }],
			})

			expect(next).toBe(prior)
		})

		it('drops each check on a reset', () => {
			const next = formReducer(
				{ ...initialState(), checks: { name: makeCheck('ada') } },
				{ type: 'reset' },
			)

			expect(next.checks).toEqual({})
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
				questions: undefined,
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
				questions: undefined,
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
					questions: undefined,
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
				questions: undefined,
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
				submitted: null,
			}

			const set = (name: keyof Tagged, value: unknown) =>
				formReducer(prior, {
					type: 'set-value',
					name,
					value,
					validate: undefined,
					questions: undefined,
					validateOn: 'submit',
				})

			expect(set('tags', ['a']).dirty).toBe(prior.dirty)

			expect(set('when', new Date(0)).dirty).toBe(prior.dirty)

			expect(set('tags', ['a', 'b']).dirty).toEqual({ tags: true })
		})

		it('validates only a field that has a result when validateOn is "submit"', () => {
			const write = (errors: FormState<Values>['errors'], value: string) =>
				formReducer(
					{ ...initialState(), errors, touched: { name: true } },
					{
						type: 'set-value',
						name: 'name',
						value,
						validate: validators,
						questions: undefined,
						validateOn: 'submit',
					},
				).errors

			// Before the first submit, a touched field has no result.
			expect(write({}, '')).toEqual({})

			expect(write({ name: ['stale'] }, 'Ada')).toEqual({ name: undefined })

			// A field that passed the submit has a result too.
			expect(write({ name: undefined }, '')).toEqual({ name: ['required'] })
		})

		it('validates only the changed field when validateOn is "change"', () => {
			const next = formReducer(initialState(), {
				type: 'set-value',
				name: 'name',
				value: '',
				validate: validators,
				questions: undefined,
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
					questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'set-value',
				name: 'password',
				value: 'abd',
				validate: match,
				questions: undefined,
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
					settledIssues: {},
					rows: {},
					nextRow: 0,
					formError: null,
					submitted: null,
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
						questions: undefined,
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
						questions: undefined,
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
							questions: undefined,
							validateOn,
						})

						expect(next.errors.name).toBeUndefined()

						expect(next.external).toEqual({})
					}
				},
			)

			it('drops name from external and replaces the issue when validateOn is "submit"', () => {
				const prior = serverState()

				const next = formReducer(prior, {
					type: 'set-value',
					name: 'name',
					value: 'Grace',
					validate: validators,
					questions: undefined,
					validateOn: 'submit',
				})

				expect(next.errors).toEqual({ name: undefined })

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
				questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name'],
				validate: validators,
				questions: undefined,
				validateOn: 'touched',
			})

			expect(next).toBe(prior)
		})

		it('marks the field touched and validates only that field', () => {
			const next = formReducer(initialState(), {
				type: 'set-touched',
				names: ['name'],
				validate: validators,
				questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name'],
				validate: validators,
				questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'set-touched',
				names: ['name', 'age'],
				validate: validators,
				questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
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
				questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'sync-values',
				values: { name: 'Grace', age: 45 },
				questions: undefined,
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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'sync-values',
				values: sharedValues,
				questions: undefined,
			})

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
				settledIssues: {},
				rows: {},
				nextRow: 0,
				formError: null,
				submitted: null,
			}

			const next = formReducer(prior, {
				type: 'submit-validate',
				values: initialState().values,
				formError: null,
				errors: { age: ['too young'] },
				touched: { name: true, age: true },
				checks: {},
			})

			expect(next.values).toBe(prior.values)

			expect(next.errors).toEqual({ age: ['too young'] })

			expect(next.touched).toEqual({ name: true, age: true })

			// The submit result replaces each external issue.
			expect(next.external).toEqual({})
		})
	})
})

describe('formReducer save', () => {
	type Trip = { stops: { city: string }[] }

	const run = { touched: {}, errors: {}, formError: null, checks: {} }

	const edit = { validate: undefined, questions: undefined, validateOn: 'submit' } as const

	function submitted(): FormState<Trip> {
		const state: FormState<Trip> = {
			...initialState(),
			values: { stops: [{ city: 'Oslo' }] },
			defaults: { stops: [{ city: 'Oslo' }] },
			rows: { stops: [{ key: '0', start: { city: 'Oslo' } }] },
			nextRow: 1,
			submitted: null,
		}

		const next = formReducer(state, {
			type: 'set-value',
			name: 'stops.0.city',
			value: 'Rome',
			...edit,
		})

		return formReducer(next, { type: 'submit-validate', values: next.values, ...run })
	}

	it('compares the fields of the rows to the saved values', () => {
		const state = submitted()

		const saved = formReducer(state, { type: 'save', values: state.values })

		expect(saved.dirty).toEqual({})

		const back = formReducer(saved, {
			type: 'set-value',
			name: 'stops.0.city',
			value: 'Oslo',
			...edit,
		})

		expect(back.dirty).toEqual({ stops: true, 'stops.0.city': true })
	})

	it('marks a field that changed while the submit ran', () => {
		const state = submitted()

		const changed = formReducer(state, {
			type: 'change-rows',
			list: 'stops',
			change: { type: 'remove', index: 0 },
			...edit,
		})

		const saved = formReducer(changed, { type: 'save', values: state.values })

		expect(saved.defaults).toBe(state.values)

		expect(saved.dirty).toEqual({ stops: true })
	})

	it('keeps the start value of a row when the rows changed while the submit ran', () => {
		const state = submitted()

		const changed = formReducer(state, {
			type: 'change-rows',
			list: 'stops',
			change: { type: 'insert', index: 0, row: { city: '' } },
			...edit,
		})

		const saved = formReducer(changed, { type: 'save', values: state.values })

		expect(saved.rows.stops?.map((row) => row.start)).toEqual([{ city: '' }, { city: 'Oslo' }])
	})

	it.each<[string, FormAction<Trip>]>([
		['reset', { type: 'reset' }],
		['sync', { type: 'sync-values', values: { stops: [] }, questions: undefined }],
		['newer submit', { type: 'submit-validate', values: { stops: [] }, ...run }],
	])('changes nothing after a %s', (_, action) => {
		const state = submitted()

		const later = formReducer(state, action)

		expect(formReducer(later, { type: 'save', values: state.values })).toBe(later)
	})
})
