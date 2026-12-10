import { describe, expectTypeOf, it } from 'vitest'
import type { FormProps, FormSchema, FormSubmitHandler } from '../../modules/form'
import { Form, schemaResolver } from '../../modules/form'

type Raw = { age: string }

type Parsed = { age: number }

declare const typed: {
	'~standard': FormSchema['~standard'] & { types?: { input: Raw; output: Parsed } }
}

declare const untyped: FormSchema

const defaults: Raw = { age: '' }

describe('Form with a schemaResolver map', () => {
	it('gives onSubmit the output type of the schema, and the helpers the type of the fields', () => {
		Form({
			defaultValues: defaults,
			validate: schemaResolver(typed, defaults),
			onSubmit: (values, helpers) => {
				expectTypeOf(values).toEqualTypeOf<Parsed>()

				expectTypeOf(helpers.reset).parameter(0).toEqualTypeOf<Raw | undefined>()
			},
			children: null,
		})
	})

	it('gives onSubmit the type of the fields for a schema with no types', () => {
		Form({
			defaultValues: defaults,
			validate: schemaResolver(untyped, defaults),
			onSubmit: (values) => expectTypeOf(values).toEqualTypeOf<Raw>(),
			children: null,
		})
	})

	it('gives onSubmit the type of the fields for a map that you write', () => {
		Form({
			defaultValues: defaults,
			validate: { age: (value) => (value ? undefined : 'Required') },
			onSubmit: (values) => expectTypeOf(values).toEqualTypeOf<Raw>(),
			children: null,
		})
	})

	it('refuses a schema map with output when an explicit type gives no output', () => {
		Form<Raw>({
			defaultValues: defaults,
			// @ts-expect-error The map gives Parsed, and `Form<Raw>` says the output is Raw.
			validate: schemaResolver(typed, defaults),
			children: null,
		})

		Form<Raw>({
			defaultValues: defaults,
			validate: schemaResolver(untyped, defaults),
			onSubmit: (values) => expectTypeOf(values).toEqualTypeOf<Raw>(),
			children: null,
		})

		Form<Raw, Parsed>({
			defaultValues: defaults,
			validate: schemaResolver(typed, defaults),
			onSubmit: (values) => expectTypeOf(values).toEqualTypeOf<Parsed>(),
			children: null,
		})
	})

	it('keeps a handler of the fields type valid with no map', () => {
		expectTypeOf<FormSubmitHandler<Raw>>().toExtend<NonNullable<FormProps<Raw>['onSubmit']>>()
	})
})
