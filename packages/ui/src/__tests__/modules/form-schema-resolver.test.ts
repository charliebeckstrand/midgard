// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { FormSchema } from '../../modules/form/engine/form-schema-resolver'
import { schemaResolver } from '../../modules/form/engine/form-schema-resolver'
import { runFormOutput, runFormRule, runValidators } from '../../modules/form/engine/form-validate'
import { deferred } from '../helpers/deferred'

type Values = { name: string; age: number; passwordConfirm: string }

const defaults: Values = { name: '', age: 0, passwordConfirm: '' }

type Issue = { message: string; path?: ReadonlyArray<PropertyKey | { key: PropertyKey }> }

function makeSchema(issues: Issue[]) {
	const validate = vi.fn((value: unknown) => (issues.length === 0 ? { value } : { issues }))

	return { '~standard': { version: 1, vendor: 'test', validate } } satisfies FormSchema
}

describe('schemaResolver', () => {
	it('returns a Validators map keyed by every defaultValues field', () => {
		const validators = schemaResolver(makeSchema([]), defaults)

		expect(Object.keys(validators).sort()).toEqual(['age', 'name', 'passwordConfirm'])
	})

	it('collects every issue per field in schema order', () => {
		const validators = schemaResolver(
			makeSchema([
				{ path: ['name'], message: 'required' },
				{ path: ['name'], message: 'too short' },
				{ path: ['age'], message: 'too young' },
			]),
			defaults,
		)

		expect(validators.name?.('', defaults)).toEqual(['required', 'too short'])

		expect(validators.age?.(0, defaults)).toEqual(['too young'])
	})

	it('deduplicates identical messages on the same field', () => {
		const validators = schemaResolver(
			makeSchema([
				{ path: ['name'], message: 'too short' },
				{ path: ['name'], message: 'too short' },
				{ path: ['name'], message: 'no digits' },
			]),
			defaults,
		)

		expect(validators.name?.('', defaults)).toEqual(['too short', 'no digits'])
	})

	it('returns undefined for fields without an issue', () => {
		const validators = schemaResolver(
			makeSchema([{ path: ['name'], message: 'required' }]),
			defaults,
		)

		expect(validators.age?.(30, defaults)).toBeUndefined()

		expect(validators.passwordConfirm?.('', defaults)).toBeUndefined()
	})

	it('routes cross-field refinement issues to the path the schema specifies', () => {
		const validators = schemaResolver(
			makeSchema([{ path: ['passwordConfirm'], message: 'must match' }]),
			defaults,
		)

		expect(validators.passwordConfirm?.('', defaults)).toEqual(['must match'])

		expect(validators.name?.('', defaults)).toBeUndefined()
	})

	it('gives the first issue with no field (empty path) to the rule of the whole form, not to a field', () => {
		const validators = schemaResolver(
			makeSchema([
				{ path: [], message: 'global' },
				{ path: [], message: 'second' },
			]),
			defaults,
		)

		expect(validators.name?.('', defaults)).toBeUndefined()

		expect(validators.age?.(0, defaults)).toBeUndefined()

		expect(runFormRule(validators, defaults)).toBe('global')

		// The rule is under a symbol, so a field loop never runs it.
		expect(Object.keys(validators)).toEqual(['name', 'age', 'passwordConfirm'])
	})

	it('gives no issue of the whole form when the schema passes', () => {
		expect(runFormRule(schemaResolver(makeSchema([]), defaults), defaults)).toBeNull()
	})

	it('parses once per values identity and caches across fields', () => {
		const schema = makeSchema([
			{ path: ['name'], message: 'required' },
			{ path: ['age'], message: 'too young' },
		])

		const validators = schemaResolver(schema, defaults)

		const values: Values = { ...defaults }

		validators.name?.('', values)

		validators.age?.(0, values)

		validators.passwordConfirm?.('', values)

		expect(schema['~standard'].validate).toHaveBeenCalledTimes(1)
	})

	it('re-parses when the values reference changes', () => {
		const schema = makeSchema([])

		const validators = schemaResolver(schema, defaults)

		validators.name?.('', { ...defaults, name: 'a' })

		validators.name?.('', { ...defaults, name: 'b' })

		expect(schema['~standard'].validate).toHaveBeenCalledTimes(2)
	})

	it('plugs into runValidators end-to-end with one parse per pass', () => {
		const schema = makeSchema([
			{ path: ['name'], message: 'required' },
			{ path: ['age'], message: 'too young' },
		])

		const validators = schemaResolver(schema, defaults)

		const { errors } = runValidators(validators, defaults, {}, 'change')

		expect(errors).toEqual({
			name: ['required'],
			age: ['too young'],
			passwordConfirm: undefined,
		})

		expect(schema['~standard'].validate).toHaveBeenCalledTimes(1)
	})

	it('coerces non-string path segments to string keys', () => {
		const validators = schemaResolver(
			makeSchema([{ path: ['age', 0], message: 'too young' }]),
			defaults,
		)

		expect(validators.age?.(0, defaults)).toEqual(['too young'])
	})

	it('reads the key of a path segment that is an object', () => {
		const validators = schemaResolver(
			makeSchema([{ path: [{ key: 'name' }, { key: 0 }], message: 'required' }]),
			defaults,
		)

		expect(validators.name?.('', defaults)).toEqual(['required'])
	})

	it('gives an issue with no path to the rule of the whole form', () => {
		const validators = schemaResolver(makeSchema([{ message: 'global' }]), defaults)

		expect(runFormRule(validators, defaults)).toBe('global')

		expect(validators.name?.('', defaults)).toBeUndefined()
	})

	it('gives an issue at a key that the defaults do not hold to the rule of the whole form', () => {
		const validators = schemaResolver(
			makeSchema([
				{ path: ['terms'], message: 'Accept the terms' },
				{ path: ['name'], message: 'required' },
			]),
			defaults,
		)

		expect(runFormRule(validators, defaults)).toBe('Accept the terms')

		expect(validators.name?.('', defaults)).toEqual(['required'])
	})

	it('gives the parsed value of the schema as the output, from the same parse as the issues', () => {
		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: vi.fn((value: unknown) => ({
					value: { ...(value as Values), name: (value as Values).name.trim() },
				})),
			},
		} satisfies FormSchema

		const validators = schemaResolver(schema, defaults)

		const values: Values = { ...defaults, name: ' Ada ' }

		validators.name?.(' Ada ', values)

		expect(runFormOutput(validators, values)).toEqual({ ...values, name: 'Ada' })

		expect(schema['~standard'].validate).toHaveBeenCalledTimes(1)
	})

	it('passes a result with an empty list of issues, and gives the values as its output', () => {
		const schema = {
			'~standard': { version: 1, vendor: 'test', validate: () => ({ issues: [] }) },
		} satisfies FormSchema

		const validators = schemaResolver(schema, defaults)

		expect(runFormRule(validators, defaults)).toBeNull()

		expect(runFormOutput(validators, defaults)).toBe(defaults)
	})

	it('gives the values as the output of a map with no schema', () => {
		expect(runFormOutput({}, defaults)).toBe(defaults)
	})

	it('passes the promise of a schema that validates asynchronously to each field, the rule, and the output', async () => {
		const validate = vi.fn(async (value: unknown) =>
			(value as Values).name
				? { value: { ...(value as Values), age: 1 } }
				: { issues: [{ path: ['name'], message: 'required' }, { message: 'global' }] },
		)

		const validators = schemaResolver(
			{ '~standard': { version: 1, vendor: 'test', validate } } satisfies FormSchema,
			defaults,
		)

		await expect(validators.name?.('', defaults)).resolves.toEqual(['required'])

		await expect(validators.age?.(0, defaults)).resolves.toBeUndefined()

		await expect(runFormRule(validators, defaults)).resolves.toBe('global')

		const values: Values = { ...defaults, name: 'Ada' }

		await expect(runFormRule(validators, values)).resolves.toBeNull()

		await expect(runFormOutput(validators, values)).resolves.toEqual({ ...values, age: 1 })

		// One validation for each values object, shared by the fields, the rule, and the output.
		expect(validate).toHaveBeenCalledTimes(2)
	})

	it('validates the same values again after an async validation rejects', async () => {
		const validate = vi
			.fn<(value: unknown) => Promise<unknown>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue({ issues: [{ path: ['name'], message: 'taken' }] })

		const validators = schemaResolver(
			{ '~standard': { version: 1, vendor: 'test', validate } },
			defaults,
		)

		await expect(validators.name?.('', defaults)).rejects.toThrow('offline')

		await expect(validators.name?.('', defaults)).resolves.toEqual(['taken'])

		// A validation that resolves stays shared.
		await validators.age?.(0, defaults)

		expect(validate).toHaveBeenCalledTimes(2)
	})

	it('keeps the validation of newer values when an older one rejects', async () => {
		const older = deferred<unknown>()

		const validate = vi
			.fn<(value: unknown) => Promise<unknown>>()
			.mockReturnValueOnce(older.promise)
			.mockResolvedValue({ issues: [{ path: ['name'], message: 'taken' }] })

		const validators = schemaResolver(
			{ '~standard': { version: 1, vendor: 'test', validate } },
			defaults,
		)

		const first = validators.name?.('', defaults)

		const newer = { ...defaults, name: 'Ada' }

		await validators.name?.('Ada', newer)

		older.reject(new Error('offline'))

		await expect(first).rejects.toThrow('offline')

		await expect(validators.name?.('Ada', newer)).resolves.toEqual(['taken'])

		expect(validate).toHaveBeenCalledTimes(2)
	})

	it('gives each async validation the output of its own values', async () => {
		const validators = schemaResolver(
			{
				'~standard': { version: 1, vendor: 'test', validate: async () => ({ issues: [] }) },
			} satisfies FormSchema,
			defaults,
		)

		const first: Values = { ...defaults, name: 'Ada' }

		const output = runFormOutput(validators, first)

		// New values come before the first validation settles.
		runFormOutput(validators, { ...defaults, name: 'Grace' })

		await expect(output).resolves.toBe(first)
	})
})
